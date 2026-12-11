'use strict';
// ─────────────────────────────────────────────────────────────
// 「연화」 전투 프로토타입 — 튜닝 값
// (제안) = 기능명세서의 초기 제안값. 플레이테스트로 조정한다.
// ─────────────────────────────────────────────────────────────
const CFG = {
  VIEW_W: 960, VIEW_H: 540,       // 내부 해상도. 1920×1080에서 정확히 2배 업스케일
  CAM_FEET_Y: 290,                // 세로로 긴 맵(맵 1~4): 카메라가 연호 발을 화면 위에서 이 높이에 둔다 (위 290 · 아래 250px — 아래층 병사의 머리·몸통이 보인다)
  CAM_EDGE_TOP: 150, CAM_EDGE_BOTTOM: 460,   //   발이 화면에서 이 범위를 벗어나면 카메라가 늦지 않고 바로 따라간다 (빠른 낙하 · 벽타기)

  // ── 이동 (3. 조작 체계)
  // 넓어진 맵(층 간격 220 → 280, 발판 사이 ×1.4)에 맞춰 이동 성능을 함께 올렸다. 중력은 그대로라 점프 곡선의 느낌은 같다
  RUN_SPEED: 360,                 // 306 → 360 (×1.18). 처음 235에서 ×1.53
  GROUND_ACCEL: 3980,             // 가속도도 같은 비율 → 최고 속도에 닿는 시간(약 0.09초)은 그대로
  AIR_ACCEL: 2600,
  GRAVITY: 1750,
  MAX_FALL: 1000,                 // 900 → 1000 (층이 높아져 떨어지는 거리가 길다)
  JUMP_V: 752,                    // 640 → 752: 한 번 점프 높이 약 117 → 162px, 체공 0.73 → 0.86초 (반 층 140px을 넘는다)
  DOUBLE_JUMP: true,              // 더블 점프 여부 미정 → 프로토타입에선 켜 둠
  DOUBLE_JUMP_V: 670,             // 570 → 670: 두 번 점프 합계 약 210 → 290px (한 층 280px에 닿는다)
  JUMP_CUT: 0.45,
  COYOTE_TIME: 0.1,
  JUMP_BUFFER: 0.12,
  DASH_SPEED: 780,                // Shift 대시/회피 (제안 660) — 거리 약 112 → 133px. 무적 시간(DASH_TIME)은 그대로
  DASH_TIME: 0.17,
  DASH_COOLDOWN: 0.45,

  // ── 벽타기 (조작은 그대로: 공중에서 벽 쪽 A/D를 누르고 있으면 붙고, Space로 찬다)
  //  담장·잔해처럼 손이 걸리는 면에만 붙는다. 쇠 덧문 · 옻칠한 나무 · 맵 끝 벽은 미끄러워 붙지 않는다
  WALL_SLIDE: 120,                // 벽에 붙어 미끄러지는 최고 속도 (px/초)
  WALL_SLIDE_ACCEL: 900,          // 붙은 뒤 그 속도까지 붙는 빠르기 — 처음 잠깐은 멈춘 듯 붙어 있다
  WALL_CLIMB_V: 650,              // 벽 쪽을 누른 채 Space: 같은 벽을 차고 위로 (약 121px)
  WALL_CLIMB_VX: 150,             //   벽에서 살짝 떨어졌다가 다시 붙는다
  WALL_CLIMB_LOCK: 0.12,          //   이 시간 동안은 좌우 입력이 먹지 않는다
  WALL_JUMP_V: 690,               // 반대쪽 · 손을 뗀 채 Space: 벽을 멀리 찬다 (약 136px)
  WALL_JUMP_VX: 420,
  WALL_JUMP_LOCK: 0.18,
  WALL_COYOTE: 0.1,               // 벽에서 손을 뗀 직후에도 이 시간 안에는 벽을 찰 수 있다
  MANTLE_REACH: 72,               // 발이 윗면보다 이만큼 아래까지는 모서리를 잡고 자동으로 올라선다
  MANTLE_TIME: 0.2,

  // ── C-01~03 조작: 좌클릭 = 낫, 우클릭을 누르고 있는 동안 = 연막 분사. 모드 전환(Q) · 패링은 없앴다
  // 돌진 일격: 연막에 혼란한 적 · 떨어진 매가 사거리 안이면 강조되고, 그쪽으로 좌클릭하면(몸 위가 아니어도) 달려들어 꿰뚫고
  //  한 방에 벤 뒤 등 뒤에 선다 (연막에 혼란한 적은 連鎖, 쳐내 떨군 매는 一擊)
  BLOW_RANGE: 620,                // 돌진할 수 있는 가로 거리 (360 → 620 · 몸이 조금이라도 화면에 보이는 적만 — 실제로는 화면 끝까지 약 500~570)
  BLOW_DY: 300,                   // 발 높이 차 (80 → 300: 한 층 위아래 적에게도 달려든다)
  BLOW_HOVER_PAD: 16,             // 커서가 몸 위(이만큼 넉넉하게)에 있으면 그 적이 먼저
  BLOW_AIM_CONE: 0.9,             // 아니면 연호 가슴 → 커서 방향에서 이 각도(라디안, 약 52도) 안의 적 — 방향이 가장 맞고 가까운 적에게 달려든다
  BLOW_WIND: 0.05,                // 준비 (1프레임)
  BLOW_SPEED: 2600,               // 달려드는 속도 (px/초) — 먼 적일수록 오래 걸리되
  BLOW_DASH_MIN: 0.07,            //   가까워도 이만큼은 달려든다
  BLOW_STRIKE: 0.08,              // 꿰뚫어 베는 시간 (4프레임) — 이 첫머리에 벤다
  BLOW_THROUGH: 64,               // 적 몸 가운데에서 이만큼 지나가 선다 (디딜 곳이 없으면 그 앞에서 멈춘다)
  BLOW_RECOVER: 0.22,             // 마무리 (5·6프레임) — 이동 · 점프 · 대시 · 클릭이 바로 끊는다

  // ── Y-10~12 증기 게이지
  //  연막이 넉넉하지 않게: 가득 차 있어도 2.5초 분사하면 바닥나고, 다 채우는 데 약 14초 걸린다.
  //  아껴 쓰거나 연막 連鎖로 되찾아야 한다 (CHAIN_STEAM)
  STEAM_DRAIN: 40,                // Y-10 초당 40% (제안 25 → 빨리 닳게)
  STEAM_REUSE: 30,                // Y-11 고갈 후 30%까지 차야 재사용 (제안)
  STEAM_REGEN: 8,                 // Y-12 초당 8% (제안 15 → 느리게 찬다)
  STEAM_REGEN_DELAY: 1.5,         // Y-12 발사를 멈추고 1.5초 후부터 (제안 1초)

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
  FIRE_HURTS_PLAYER: false,       // C-14 (제안은 true): 횃불 폭발 · 번지는 불 · 바닥 화염이 연호에게 피해를 주는지. 뜨거운 바닥(맵 4)과는 별개
  FIRE_PLAYER_DAMAGE: 10,
  BLAST_PLAYER_DAMAGE: 18,

  // ── C-20~23 낫 (좌클릭)
  COMBO_MAX: 3,
  COMBO_GRACE: 0.4,               // C-21 입력 유예 0.4초 (제안)
  // C-22 연기 연계 (제안): 구름 안 혼란 상태의 적에게
  //   'any'      → 낫 아무 타격이나 일격 처치 (트레일러 기본값: 연막→낫 연계가 확실히 보이게)
  //   'finisher' → 3타만 일격, 1·2타는 CONFUSED_DAMAGE_MULT 배 피해
  //   'none'     → 일격 없이 추가 피해만
  CONFUSED_EXECUTE: 'any',
  CONFUSED_DAMAGE_MULT: 2,

  // ── 병사의 정면 방어 — 낫만 휘둘러서는 밀어붙이지 못하게 (연막과 섞어 쓰게 한다)
  //  교전 중인 병사는 정면에서 오는 낫을 창대로 막는다 (피해 0, 연호가 뒤로 튕긴다).
  //  막지 못할 때: 연막에 혼란 · 불붙음 · 경직 · 찌르는 중/거두는 중 · 등 뒤 · 신병(맵 데이터 rookie: true)
  //  3타는 방어를 깨뜨린다: 피해는 없고 GUARD_BREAK_TIME 동안 무방비로 휘청인다
  GUARD_BREAK_TIME: 0.9,          // 방어가 깨져 휘청이는 시간 — 그동안 3연격을 다시 넣으면 쓰러진다
  GUARD_OPEN_TIME: 0.45,          // 낫이 한 번 들어가면 이 시간 동안은 방어가 풀린 채다 (연격이 중간에 막히지 않게)
  GUARD_RECOIL: 150,              // 막혔을 때 연호가 뒤로 튕기는 속도 (px/초)

  // ── 연막 連鎖 (C-22): 연막에 혼란한 적을 낫 한 번에 베면 '連鎖'. CHAIN_WINDOW 안에 다음 혼란한 적을 베면 二連鎖 · 三連鎖 …
  //  쳐내 떨군 매 · 보스 무방비의 一擊과 구분된다. 連鎖로 쓰러뜨릴 때마다 증기가 돌아온다 (연막 → 낫 → 연막)
  CHAIN_WINDOW: 1.6,              // 連鎖가 이어지는 시간 (초) — 벨 때마다 다시 잰다
  CHAIN_STEAM: 15,                // 連鎖 한 번에 돌아오는 증기 (%)

  // ── 경보 · 증원 — 발각의 대가 (맵 데이터 reinforce: true 인 맵만: 맵 1~3)
  //  병사가 연호를 보고 교전에 들어가면 머리 위 징을 울리며 ALARM_CALL초 동안 경보를 외친다.
  //  그 안에 쓰러뜨리거나 연막에 가두거나 불붙이면 끊기고(맞아 휘청이는 동안은 멈춘다), 다 외치면 화면 밖에서 증원이 달려온다.
  //  신병은 경보를 외치지 않는다. 연막 連鎖 · 一擊으로 소리 없이 쓰러뜨리면 경보 자체가 울리지 않는다
  ALARM_CALL: 2.0,
  REINFORCE_COUNT: 2,             // 한 번에 달려오는 병사 수 (화면 양쪽 밖에서 나눠 온다)
  REINFORCE_MAX: 3,               // 맵 한 판에 오는 증원 횟수 상한
  ALARM_REARM: 3.0,               // 증원이 온 뒤에는 교전이 모두 끝나고 이만큼 지나야 다음 경보를 외칠 수 있다

  // ── 화면
  PIXEL_BG: true,                 // 맵 배경(시차 레이어 · 월드 · 맵 소품)만 2배 굵은 픽셀로 (js/pixel.js). 주소에 ?pixelbg=0 이면 끈다
  GUIDE_ARROWS: true,             // 연호 둘레의 길 안내 호: 붉은 호 = 관문을 막은 적 중 화면 밖에 있는 적 · 금빛 호 = 열린 관문 / 열린 출구 문 (맵 1~3 · 6, js/hud.js drawGuide)
  INK_SIZE: 75,                   // 연막 一擊 수묵 낙관의 먹물 반지름 (화면 1080 기준 px · 150 → 75)
  GUIDE_R: 190,                   //   호 반지름 (화면 1080 기준 px · 월드 약 95px — 연호 몸과 삿갓 바깥)

  // ── Y-01~04 HP
  HP_MAX: 100,                    // Y-01 (제안)
  IFRAME: 0.8,                    // Y-02 피격 후 무적 (제안)
  HURT_LOCK: 0.35,                // 피격 직후 조작 제한 — 그동안 맞고 젖혀진 프레임(player_death 1번째)을 보여 준다
  RESPAWN_DELAY: 2.6,             // Y-04 사망 연출 후 체크포인트 재시작
  // 사망 · 리스폰 장막 (js/hud.js drawVeil): 쓰러지면 비네트가 연호 쪽으로 조여 들며 화면이 어두워지고(VEIL_START초부터
  //  다시 서기 0.25초 전까지 — 그 뒤는 온통 어둠), 체크포인트에서 무릎 꿇었다 일어서는 동안(REVIVE_TIME) 비네트가 풀리며 밝아진다(VEIL_OPEN)
  // 스테이지 입장 · 퇴장 (js/flow.js)
  DOOR_WALK: 190,                 // 문을 드나드는 걸음 빠르기 (px/초) — 달리기(RUN_SPEED)의 절반쯤
  DOOR_OPEN: 0.75,                // 입구 · 출구 문이 열리는 · 닫히는 시간 (초). 맵 4 정문은 1.1초
  WIPE_TIME: 0.7,                 // 검은 화면 전환: 오른쪽에서 왼쪽으로 덮는 데 · 걷히는 데 걸리는 시간 (초)
  WIPE_HOLD: 0.25,                // 온통 검은 채로 머무는 시간 (다음 맵을 이때 불러온다)
  VEIL_START: 0.45,
  VEIL_OPEN: 1.5,
  REVIVE_TIME: 0.95,              // 다시 일어서는 모션(player_respawn 6프레임) — 그동안은 조작 없이 제자리

  // ── 7.3 적 (일반 병사)
  ENEMY_HP: 3,                    // 낫 3타 처치 (제안)
  ENEMY_DAMAGE: 14,
  ENEMY_WALK: 52,
  ENEMY_SEARCH_SPEED: 90,
  ENEMY_CHASE: 140,
  ENEMY_STEP: 90,                 // 쫓던 병사가 뛰어오르는 기단 높이 상한 (px) — 이보다 높은 담장 · 기단은 못 오른다 (맵 1~4 · 층이 높아져 70 → 90)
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
  ESCAPE_TIME: 100,               // S-06 해시계 제한시간 (제안 90). 맵 4가 1.4배 넓어지고 층이 생겨 쉬지 않고 달리는 시간이 30 → 어림 37초라 여유 60초를 맞춰 100
  TIMER_WARN: 0.2,                // U-05 남은 20%부터 경고 색 (제안)
  SMOKE_SIGHT_CUT: 0.72,          // S-04 연기 농도 1일 때 적 시야가 이만큼 줄어든다
  SMOKE_HIDE_DENSITY: 0.7,        // S-05 이보다 짙은 연기 속에서는 바로 옆이 아니면 보이지 않는다
  SMOKE_THIN_MIN: 0.25,           // S-07 해시계가 다 돌면 연기가 이만큼까지 옅어진다
  SMOKE_SPREAD: 900,              // S-04 환풍구에서 연기 앞머리가 번져 나가는 속도 (px/초)
  SMOKE_SPREAD_RAMP: 420,         //      앞머리가 옅은 데서 짙어지기까지의 폭 (px)
  STEAM_JET_DAMAGE: 12,           // 탈출 장애물: 증기 분출 배관
  CRUMBLE_DELAY: 0.5,             // 탈출 장애물: 무너지는 마루 — 밟고 이 시간 뒤 무너진다
  HOT_FLOOR_DAMAGE: 10,           // 탈출 장애물: 끓는 도랑 · 불씨 도랑 — 디디면 데어 튀어 오른다 (무적 시간에는 튀기만)
  HOT_FLOOR_BOUNCE: 640,          // 560 → 640 (점프가 높아진 만큼)
  MECH_WAKE_TIME: 1.3,            // S-03 잠든 기계 보병이 김을 뿜고 일어서서 창을 겨누기까지 (컷신)

  // ── 보스전 — 맵 5 기화궁 원당 · 침묵의 고행자, 말라카이 (js/boss.js)
  BOSS_HP: 144,                   // 낫 한 타 = 1 (48 → 3배: 싸움이 너무 빨리 끝났다)
  BOSS_FOCUS_TIME: [4.8, 5.6, 6.4], // 연막 속에 이만큼(초) 서 있으면 잡념이 차 결계가 깨진다 (페이즈별 · 1.3/1.6/1.9 → 2.4/2.8/3.2 → 충전 속도 절반)
  BOSS_GUARD_DMG: 0.15,           // 결계가 서 있을 때 낫 한 타 — 튕겨 나가도 얕게 베인다 (무방비 한 타 1.5의 1/10)
  BOSS_FOCUS_DECAY: 0.18,         // 연막 밖에서는 잡념이 초당 이만큼 가라앉는다 (0..1) — 연막이 잠깐 걷혀도 쌓인 잡념이 금방 날아가지 않게
  BOSS_GROGGY_TIME: 3.2,          // 결계가 깨진 뒤 무릎 꿇고 무방비인 시간
  BOSS_EXECUTE_DMG: 5,            // 무방비에 들어간 첫 타격 (一擊)
  BOSS_GROGGY_MULT: 1.5,          // 그다음 타격 배율
  BOSS_PHASE2: 0.6,               // 체력 60%: 천수불이 깨어난다 (기계 팔이 내려친다)
  BOSS_PHASE3: 0.25,              // 체력 25%: 재갈이 깨진다 (사자후)
  BOSS_SLAM_DAMAGE: 18,           // 석장 내려찍기 (가까이)
  BOSS_WAVE_DAMAGE: 14,           //   바닥을 타고 달리는 충격파 — 뛰어넘는다
  BOSS_BEAD_DAMAGE: 10,           // 염주 탄 — 낫으로 쳐낼 수 있다
  BOSS_DASH_DAMAGE: 18,           // 증기 장타
  BOSS_HAND_DAMAGE: 20,           // 천수불의 손
  BOSS_ROAR_DAMAGE: 22,           // 사자후 — 뛰어넘을 수 없다. 대시 무적으로 뚫는다

  // ── 맵 6 기화궁 지붕 · 달밤 용마루 — 골목 틈 (js/level.js pits)
  FALL_RESPAWN: 'start',          // 골목 틈에 떨어지면: 'start' 맵 처음 지붕부터 · 'checkpoint' 마지막 체크포인트부터 (쓰러뜨린 적은 그대로)
  FALL_RESPAWN_DELAY: 1.5,        // 떨어진 뒤 다시 서기까지 (초)

  // ── 기계 해동청 (js/flyer.js) — 맵 6의 하늘을 나는 몹
  FLYER_HP: 2,                    // 낫 2타
  FLYER_SPEED: 170,               // 순찰 · 맴돌기 최고 속도 (px/초)
  FLYER_ALT: 235,                 // 교전 중 연호 발보다 이만큼 위에서 맴돈다 (땅에서 휘두르는 낫은 닿지 않는다)
  FLYER_VISION: 400,              // 순찰 중 시야 반경 (둘레 전부)
  FLYER_PERCH_VISION: 290,        // 횃대에 앉은 매의 시야 (앞쪽만 본다 — 뒤로 다가가면 들키지 않는다)
  FLYER_AIM: 0.62,                // 겨냥: 방울이 울리고 붉은 점선이 연호를 쫓는다
  FLYER_AIM_LOCK: 0.24,           //   겨냥 마지막 이 시간 동안은 점선이 멈춘다 (이때 피한다)
  FLYER_DIVE_SPEED: 640,          // 내리꽂기 속도
  FLYER_DIVE_DAMAGE: 12,
  FLYER_SKIM: 0.6,                // 내리꽂은 뒤 지붕 위를 낮게 스치는 시간 — 베기 쉬운 틈
  FLYER_COOLDOWN: [1.5, 2.6],     // 내리꽂기 사이 쉬는 시간 (초, 범위)
  FLYER_MAX_DIVERS: 2,            // 동시에 겨누거나 내리꽂는 매 수
  FLYER_GROUNDED: 2.6,            // 연막에 떨어지거나 쳐내기를 당해 지붕에서 퍼덕이는 시간 — 이때 베면 一擊

  // ── 화면 후처리 셰이더 (js/post.js) — 주소 끝에 ?post=0 을 붙이면 끈 채로 연다
  POST_FX: true,
  POST_BLOOM: 0.75,               // 빛 번짐 세기 (횃불 · 불 · 베기 궤적)
  POST_BLOOM_THRESHOLD: 0.64,     // 이보다 밝은 곳만 번진다 (0..1)
  POST_GRADE: 1,                  // 색보정 세기: 그늘은 남보랏빛, 빛은 따뜻하게 (0 = 원래 색)
  POST_VIGNETTE: 0.28,            // 화면 가장자리 어둡게
  POST_GRAIN: 0.035,              // 필름 그레인
  POST_ABERRATION: 0.0016,        // 평소 색수차 (타격 · 폭발 때 잠깐 커진다)
};

// 낫 3연격. 시간 단위 초, 거리 단위 내부 픽셀
const ATTACKS = [null,
  { dur: 0.22, active: [0.04, 0.11], reach: 116, height: 92,  dmg: 1, knock: 150, lunge: 170, hitstop: 0.055, shake: 0.2 },
  { dur: 0.22, active: [0.04, 0.11], reach: 120, height: 96,  dmg: 1, knock: 170, lunge: 180, hitstop: 0.055, shake: 0.22 },
  { dur: 0.40, active: [0.10, 0.20], reach: 146, height: 108, dmg: 1, knock: 470, lunge: 250, hitstop: 0.10, shake: 0.45, finisher: true },
];
// 돌진 일격의 한 방 (game.js hitEnemy): 막히지 않고 늘 한 번에 쓰러뜨린다. link: 連鎖로 칠지(연막) 一擊으로 칠지(쳐내 떨군 매)
const BLOW_ATTACK = { dur: 0.3, active: [0, 0], reach: 0, height: 0, dmg: 1, knock: -110, lunge: 0, hitstop: 0.06, shake: 0.3, blow: true };

// 연호 스프라이트 시트(js/sprite.js)를 화면에 그리는 배율. 시트를 만들 때 이미 게임 크기(서 있을 때 키 ≈ 116px)로
// 줄여 두었으므로 1:1. 픽셀 아트가 뭉개지지 않도록 정수만 쓴다
const PLAYER_SCALE = 1;
