'use strict';
// ─────────────────────────────────────────────────────────────
// 「연화」 전투 프로토타입 — 튜닝 값
// (제안) = 기능명세서의 초기 제안값. 플레이테스트로 조정한다.
// ─────────────────────────────────────────────────────────────
const CFG = {
  VIEW_W: 960, VIEW_H: 540,       // 내부 해상도. 1920×1080에서 정확히 2배 업스케일

  // ── 이동 (3. 조작 체계)
  RUN_SPEED: 306,                 // 235 × 1.3 (이동속도 30% 상향)
  GROUND_ACCEL: 3380,             // 가속도도 ×1.3 → 최고 속도에 닿는 시간(약 0.09초)은 그대로
  AIR_ACCEL: 2210,
  GRAVITY: 1750,
  MAX_FALL: 900,
  JUMP_V: 640,
  DOUBLE_JUMP: true,              // 더블 점프 여부 미정 → 프로토타입에선 켜 둠
  DOUBLE_JUMP_V: 570,
  JUMP_CUT: 0.45,
  COYOTE_TIME: 0.1,
  JUMP_BUFFER: 0.12,
  DASH_SPEED: 660,                // Shift 대시/회피 (제안)
  DASH_TIME: 0.17,
  DASH_COOLDOWN: 0.45,

  // ── C-01~03 모드 전환
  MODE_SWITCH_DELAY: 0.3,         // C-01 (제안)
  START_MODE: 'smoke',

  // ── Y-10~12 증기 게이지
  STEAM_DRAIN: 25,                // Y-10 초당 25% (제안)
  STEAM_REUSE: 30,                // Y-11 고갈 후 30%까지 차야 재사용 (제안)
  STEAM_REGEN: 15,                // Y-12 초당 15% (제안)
  STEAM_REGEN_DELAY: 1.0,         // Y-12 발사를 멈추고 1초 후부터 (제안)

  // ── C-10~12 연기 모드
  SMOKE_RATE: 40,                 // 초당 연기 입자 수
  SMOKE_RANGE_MIN: 70,            // 커서 거리 → 연기가 멈추는 거리 (최소/최대)
  SMOKE_RANGE_MAX: 230,
  SMOKE_DRAG: 3.0,
  SMOKE_LIFE: 4.0,                // C-11 구름 지속 4초 (제안)
  SMOKE_CONFUSE_LINGER: 1.0,      // 구름 밖으로 나온 뒤에도 혼란 유지
  CONFUSED_VISION: 70,            // C-12 구름 안 적의 시야 반경
  PLAYER_SMOKE_CLEAR: 34,         // 가독성: 플레이어 주변 연기를 걷어내는 반경

  // ── C-13~14 횃불 점화 (설정: 곰방대 연기 = 가연성 증기)
  TORCH_COOLDOWN: 6.0,            // C-14 재사용 대기시간 (미정 → 6초 가정)
  BLAST_RADIUS: 92,
  BLAST_DAMAGE: 1.2,
  BURN_TIME: 2.2,
  BURN_DPS: 0.8,
  FIRE_TICK_DAMAGE: 0.4,
  FIREZONE_TIME: 2.6,
  FIRE_HURTS_PLAYER: true,        // C-14 (제안)
  FIRE_PLAYER_DAMAGE: 10,
  BLAST_PLAYER_DAMAGE: 18,

  // ── C-20~23 낫 모드
  COMBO_MAX: 3,
  COMBO_GRACE: 0.4,               // C-21 입력 유예 0.4초 (제안)
  // C-22 연기 연계 (제안): 구름 안 혼란 상태의 적에게
  //   'any'      → 낫 아무 타격이나 일격 처치 (트레일러 기본값: 연막→낫 연계가 확실히 보이게)
  //   'finisher' → 3타만 일격, 1·2타는 CONFUSED_DAMAGE_MULT 배 피해
  //   'none'     → 일격 없이 추가 피해만
  CONFUSED_EXECUTE: 'any',
  CONFUSED_DAMAGE_MULT: 2,

  // ── Y-01~04 HP
  HP_MAX: 100,                    // Y-01 (제안)
  IFRAME: 0.8,                    // Y-02 피격 후 무적 (제안)
  HURT_LOCK: 0.35,                // 피격 직후 조작 제한 — 피격 애니메이션(4프레임) 길이와 같다
  RESPAWN_DELAY: 2.6,             // Y-04 사망 연출 후 체크포인트 재시작

  // ── 7.3 적 (일반 병사)
  ENEMY_HP: 3,                    // 낫 3타 처치 (제안)
  ENEMY_DAMAGE: 14,
  ENEMY_WALK: 52,
  ENEMY_SEARCH_SPEED: 90,
  ENEMY_CHASE: 140,
  ENEMY_WINDUP: 0.45,             // 찌르기 예비동작 (회피 가능 구간)
  ENEMY_THRUST: 0.14,
  ENEMY_RECOVER: 0.45,
  ENEMY_ATTACK_RANGE: 92,
  ENEMY_MAX_ATTACKERS: 2,         // 동시에 공격하는 적 수 제한
  VISION_PATROL: 300,             // Y-20 평상 시야
  VISION_SUSPICIOUS: 360,         // Y-21 의심 시야
  VISION_COMBAT: 540,             // Y-22 교전 시야
  SUSPICIOUS_AT: 0.35,            // 감지 게이지 → 의심
  ALLY_CALL_RADIUS: 420,          // Y-22 주변 적 호출
  LOSE_TARGET_TIME: 4.0,
  SEARCH_TIME: 4.5,

  // ── 6. 잠입·탈출 (S-01~S-10) — 맵 4 기화궁 심장부
  DESTROY_HOLD: 2.0,              // S-02 E 길게 누르기 (제안). 도중 피격 시 취소
  ESCAPE_TIME: 90,                // S-06 해시계 제한시간 (제안)
  TIMER_WARN: 0.2,                // U-05 남은 20%부터 경고 색 (제안)
  SMOKE_SIGHT_CUT: 0.72,          // S-04 연기 농도 1일 때 적 시야가 이만큼 줄어든다
  SMOKE_HIDE_DENSITY: 0.7,        // S-05 이보다 짙은 연기 속에서는 바로 옆이 아니면 보이지 않는다
  SMOKE_THIN_MIN: 0.25,           // S-07 해시계가 다 돌면 연기가 이만큼까지 옅어진다
  SMOKE_SPREAD: 900,              // S-04 환풍구에서 연기 앞머리가 번져 나가는 속도 (px/초)
  SMOKE_SPREAD_RAMP: 420,         //      앞머리가 옅은 데서 짙어지기까지의 폭 (px)
  STEAM_JET_DAMAGE: 12,           // 탈출 장애물: 증기 분출 배관
  CRUMBLE_DELAY: 0.5,             // 탈출 장애물: 무너지는 마루 — 밟고 이 시간 뒤 무너진다
};

// 낫 3연격. 시간 단위 초, 거리 단위 내부 픽셀
const ATTACKS = [null,
  { dur: 0.30, active: [0.05, 0.13], reach: 116, height: 92,  dmg: 1, knock: 150, lunge: 170, hitstop: 0.055, shake: 0.2 },
  { dur: 0.30, active: [0.05, 0.13], reach: 120, height: 96,  dmg: 1, knock: 170, lunge: 180, hitstop: 0.055, shake: 0.22 },
  { dur: 0.46, active: [0.13, 0.23], reach: 146, height: 108, dmg: 1, knock: 470, lunge: 250, hitstop: 0.10, shake: 0.45, finisher: true },
];

// 연호 스프라이트 시트(js/sprite.js)를 화면에 그리는 배율. 64×64 프레임 → 128×128로 병사·배경과 키를 맞춘다.
// 픽셀 아트가 뭉개지지 않도록 정수만 쓴다
const PLAYER_SCALE = 2;
