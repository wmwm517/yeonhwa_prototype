# 연호 · 병사 도트 스프라이트(64×64 칸)를 게임 크기(2배, 가장 가까운 점)로 키워 시트 한 장씩으로 묶는다.
#   python tools/build_sprite_sheets.py                 → asset/player_sheet.png · js/player_frames.js
#                                                          asset/enemy_sheet.png  · js/enemy_frames.js
#   python tools/build_sprite_sheets.py --preview DIR   (+ 프레임마다 기준점 · 낫날 · 입 · 창끝 · 보일러를 표시한 확인용 그림)
#   python tools/build_sprite_sheets.py --out DIR       (프로젝트 대신 DIR 아래에 쓴다 — 시험용)
# 그 다음 `node tools/embed_assets.mjs`로 data URI를 다시 만든다.
#
# 원본
#  asset/player_v3.png  8열 × 6줄: 걷기 8 · 근접 공격 6 · 점프 4 · 연기 모드 8 · 서 있기 4 · 피격 4 (오른쪽을 본다)
#   + 동작마다 따로 그린 한 줄짜리 원본 (EXTRA): 달리기 · 대시 · 돌진 일격 · 죽음 · 2단 점프 · 다시 일어섬 · 벽타기.
#     같은 64px 칸 그림을 칸 크기/64배로 키운 것이라(512 → 8배 · 416 → 6.5배 · 352 → 5.5배) 64px 칸으로 되돌린다:
#     8배는 격자가 딱 맞아 칸 평균이 곧 원래 점이고, 6.5 · 5.5배는 격자가 흐려져 있어 넓이 평균으로 줄인 뒤
#     player_v3의 27색(+ 효과 색 몇 개)으로 다시 칠해 다른 줄과 같은 도트 결로 맞춘다. 옆 칸으로 삐져나온 먼지 · 궤적은 그 프레임에 붙인다
#  asset/enemy.png      8열 × 7줄: 느린 걸음 8 · 추적 8 · 공격 8 · 점프 4 · 서 있기 4 · 피격 4 · 죽음 8 (왼쪽을 본다 → 뒤집어 오른쪽을 보게 한다)
# 칸마다 그린 자리가 같으므로(발바닥 = 칸 아래끝) 기준점(몸 중심 · 발바닥)은 시트마다 하나다. 연호의 공격 4·5번째 프레임만
# 그림이 칸 왼쪽으로 옮겨 그려져 있어 모자 꼭대기 자리로 맞춘다 (그대로 두면 휘두르는 동안 몸이 뒤로 물러난다).
# 병사는 같은 그림을 색만 바꿔 세 벌을 만든다: base 붉은 군복 · rookie 신병(잿빛 푸른 군복) · mech 기계 보병(무쇠빛)
# 필요: Python 3 · Pillow · numpy · scipy
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

ROOT = Path(__file__).resolve().parent.parent
CELL = 64
SCALE = 2          # 서 있을 때 키 ≈ 114px (예전 연호 116px · 병사 판정 키 92px)
PACK_W = 1024

PLAYER = {
  'src': 'asset/player_v3.png', 'png': 'asset/player_sheet.png', 'js': 'js/player_frames.js', 'const': 'PLAYER_FRAMES',
  'rows': [('walk', 8), ('attack', 6), ('jump', 4), ('smoke', 8), ('idle', 4), ('hit', 4)],
  'flip': False,
}
# (줄 이름, 원본, 프레임 수, 기준점을 잡는 방법). 원본은 모두 오른쪽을 보고 칸이 정사각형이다 (칸 크기 = 그림 높이)
#  'body': 프레임들의 어두운 옷(갓 · 도포) 가운데를 서 있기 그림과 같은 자리에 · 숫자: 그 프레임 하나로 잡는다 (서 있는 프레임)
#  'wall': 벽에 닿는 손 · 무릎 끝에서 몸 반폭 안쪽 (벽은 그림 오른쪽 — 연호가 벽을 마주 본다)
EXTRA = [
  ('run', 'asset/player_v3_running.png', 8, 'body'),        # 달리기 (방향키 · 전투 중 기본 이동)
  ('dash', 'asset/player_v3_dash.png', 4, 0),               # Shift 대시
  ('blow', 'asset/player_v3_dashattack.png', 6, 0),         # 돌진 일격 (연막에 혼란한 적에게)
  ('death', 'asset/player_v3_death.png', 6, 0),             # 죽음 (HP 0)
  ('djump', 'asset/player_v3_doublejump.png', 6, 0),        # 2단 점프
  ('revive', 'asset/player_v3_respawn.png', 6, 5),          # 다시 일어섬 (체크포인트)
  ('wall', 'asset/player_v3_wall.png', 4, 'wall'),          # 벽타기
]
EXTRA_PAD = 16       # 64px 칸 양옆에 붙이는 여백 (삐져나온 낫 · 궤적)
NO_BLADE = {'blow'}  # 붉은 궤적이 낫날보다 커서 낫날 자리를 찾지 않는다
HALF_W = 6.5         # 몸 반폭 13px의 칸 픽셀 (벽타기 기준점)
ENEMY = {
  'src': 'asset/enemy.png', 'png': 'asset/enemy_sheet.png', 'js': 'js/enemy_frames.js', 'const': 'ENEMY_FRAMES',
  'rows': [('walk', 8), ('chase', 8), ('attack', 8), ('jump', 4), ('idle', 4), ('hit', 4), ('death', 8)],
  'flip': True,
}
# 입 = 모자 꼭대기 가운데에서 (오른쪽 +, 아래 +) 칸 픽셀 — 서 있기 그림에서 잰 자리 (갓 드림 아래 얼굴의 턱)
MOUTH_FROM_CROWN = (3.5, 13)
# 병사 군복 색 바꾸기 (붉은 네 빛 → 다른 빛). 모자 위 붉은 장식도 같은 색이라 함께 바뀐다
RED = [(199, 70, 58), (176, 61, 51), (143, 48, 40), (140, 45, 45)]
VARIANTS = {
  'base': None,
  'rookie': [(112, 128, 156), (90, 104, 132), (70, 80, 106), (66, 76, 102)],
  'mech': [(108, 102, 114), (86, 80, 94), (64, 58, 70), (60, 56, 68)],
}


def load(path):
  return np.array(Image.open(ROOT / path).convert('RGBA')).astype(np.int32)


def masks(c):
  r, g, b, al = c[..., 0], c[..., 1], c[..., 2], c[..., 3]
  solid = al > 0
  return {
    'solid': solid,
    'dark': solid & (r < 50) & (g < 45) & (b < 45),
    'red': solid & (r > 125) & (g < 110) & (r - g > 60),
    'gold': solid & (r > 140) & (g > 0.55 * r) & (b < 0.62 * g) & (r - b > 60),
    'steel': solid & (abs(r - 186) < 4) & (abs(g - 180) < 4) & (abs(b - 172) < 4),
  }


def crown(c):
  # 모자 꼭대기: 가장 위의 어두운 줄 세 개의 가운데
  m = masks(c)['dark']
  ys = np.where(m.any(axis=1))[0]
  top = ys.min()
  xs = np.where(m[top:top + 3].any(axis=0))[0]
  return (xs.min() + xs.max() + 1) / 2, top


def blade_line(c):
  # 낫날(가장 큰 붉은 덩어리): 주축 위로 뿌리 → 배 → 끝. 뿌리는 금빛 낫자루에 가까운 쪽
  m = masks(c)
  lab, n = nd.label(m['red'], structure=np.ones((3, 3)))
  if n == 0:
    return None
  areas = nd.sum(m['red'], lab, range(1, n + 1))
  k = int(np.argmax(areas))
  if areas[k] < 25:
    return None
  ys, xs = np.where(lab == k + 1)
  P = np.stack([xs + 0.5, ys + 0.5], 1)
  ctr = P.mean(0)
  _, _, vt = np.linalg.svd(P - ctr, full_matrices=False)
  t = (P - ctr) @ vt[0]
  lo, hi = t.min(), t.max()
  pick = lambda q, w=0.1: P[(t >= lo + (hi - lo) * (q - w)) & (t <= lo + (hi - lo) * (q + w))].mean(0)
  e0, mid, e1 = pick(0.06), pick(0.5), pick(0.94)
  gy, gx = np.where(m['gold'])
  if len(gx):
    G = np.stack([gx + 0.5, gy + 0.5], 1)
    if np.min(np.hypot(*(G - e1).T)) < np.min(np.hypot(*(G - e0).T)):
      e0, e1 = e1, e0
  return [e0, mid, e1]


def spear_tip(c, ax):
  # 창끝: 삼지창 날(밝은 잿빛)에서 몸 앞쪽(오른쪽)으로 가장 먼 점. 창을 세운 그림은 가장 높은 점
  m = masks(c)['steel']
  ys, xs = np.where(m)
  if not len(xs):
    return None
  fwd = xs.max() - ax
  if fwd > 18:   # 창을 앞으로 겨눴다
    i = np.argmax(xs)
  else:
    i = np.argmin(ys)
  return np.array([xs[i] + 0.5, ys[i] + 0.5])


def pack_point(c, ax):
  # 등에 멘 놋쇠 보일러: 몸 뒤쪽(왼쪽)의 금빛 덩어리 가운데
  m = masks(c)['gold']
  ys, xs = np.where(m)
  sel = xs < ax - 2
  if sel.sum() < 6:
    return None
  return np.array([xs[sel].mean() + 0.5, ys[sel].mean() + 0.5])


def eye_point(c, ax):
  # 눈: 모자 챙(가장 긴 금빛 가로줄) 바로 아래, 얼굴 가리개의 앞쪽
  m = masks(c)['gold']
  ys = np.where(m.any(axis=1))[0]
  if not len(ys):
    return None
  best = None
  for y in range(ys.min(), min(ys.min() + 16, c.shape[0])):
    row = m[y]
    xs = np.where(row)[0]
    if len(xs) and (best is None or len(xs) > best[1]):
      best = (y, len(xs), xs)
  y, _, xs = best
  return np.array([(xs.min() + xs.max() + 1) / 2 + 3, y + 3.5])


def extra_cells(path, n):
  # 한 줄짜리 큰 원본 → (64 + 여백×2) × 64 칸 n개 (RGB 실수, 덮임 0..1)
  a = load(path).astype(np.float64)
  H = a.shape[0]
  f = H / CELL
  P = int(round(EXTRA_PAD * f))
  solid = a[..., 3] > 127
  lab, k = nd.label(solid, structure=np.ones((3, 3)))
  cell_of = np.minimum(np.arange(a.shape[1]) // H, n - 1)
  ys, xs = np.nonzero(solid)
  cnt = np.zeros((k + 1, n))
  np.add.at(cnt, (lab[ys, xs], cell_of[xs]), 1)
  owner = cnt.argmax(1)                         # 덩어리마다 픽셀이 가장 많이 든 칸
  _, (iy, ix) = nd.distance_transform_edt(lab == 0, return_indices=True)
  near = lab[iy, ix]                            # 반투명 가장자리는 가장 가까운 덩어리를 따른다
  out = []
  W = CELL + 2 * EXTRA_PAD
  for i in range(n):
    x0 = i * H - P
    c = np.zeros((H, H + 2 * P, 4))
    lo, hi = max(0, x0), min(a.shape[1], x0 + H + 2 * P)
    seg = a[:, lo:hi].copy()
    seg[~((owner[near[:, lo:hi]] == i) & (seg[..., 3] > 0))] = 0
    c[:, lo - x0:hi - x0] = seg
    al = c[..., 3:4] / 255
    pm = np.concatenate([c[..., :3] * al, al * 255], -1)   # 덮임을 곱해 둔 채로 넓이 평균
    sm = np.stack([np.array(Image.fromarray(pm[..., j].astype(np.float32), 'F').resize((W, CELL), Image.Resampling.BOX)) for j in range(4)], -1)
    A = sm[..., 3] / 255
    rgb = np.where(A[..., None] > 1e-3, sm[..., :3] / np.maximum(A[..., None], 1e-3), 0)
    out.append((rgb, A))
  return out


def extra_palette(base, cells, n=14, far=34):
  # player_v3 색 + 거기서 먼 색(피 · 먼지 · 회오리 · 붉은 궤적의 밝은 빛)을 k-means로 n개
  from scipy.cluster.vq import kmeans2
  px = np.concatenate([rgb[A >= 0.5] for rgb, A in cells])
  d = np.sqrt(((px[:, None] - base[None]) ** 2).sum(-1)).min(1)
  px = px[d > far]
  if len(px) < n * 4:
    return base
  return np.concatenate([base, kmeans2(px, n, minit='++', seed=1)[0]])


def quantize(rgb, A, pal):
  q = np.sqrt(((rgb[..., None, :] - pal[None, None]) ** 2).sum(-1)).argmin(-1)
  c = np.zeros(A.shape + (4,), np.int32)
  on = A >= 0.5
  c[on, :3] = pal[q[on]].round()
  c[on, 3] = 255
  return c


class Frame:
  def __init__(self, strip, idx, cell, ax, ay, pts):
    self.strip, self.idx = strip, idx
    big = np.repeat(np.repeat(cell, SCALE, axis=0), SCALE, axis=1)
    ys, xs = np.where(big[..., 3] > 0)
    x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    self.img = big[y0:y1, x0:x1]
    self.ax = round(ax * SCALE - x0)
    self.ay = round(ay * SCALE - y0)
    rel = lambda p: [round((p[0] - ax) * SCALE), round((p[1] - ay) * SCALE)]
    self.rp = {k: ([rel(q) for q in v] if k == 'blade' else rel(v)) for k, v in pts.items() if v is not None}


def cells(spec):
  a = load(spec['src'])
  out = {}
  for r, (name, n) in enumerate(spec['rows']):
    row = []
    for i in range(n):
      c = a[r * CELL:(r + 1) * CELL, i * CELL:(i + 1) * CELL].copy()
      if spec['flip']:
        c = c[:, ::-1]
      row.append(c)
    out[name] = row
  return out


def player_frames():
  cs = cells(PLAYER)
  # 기준점: 서 있기 그림의 발(몸 · 옷자락 아래 4줄) 가운데, 발바닥 = 칸 아래끝
  idle = cs['idle'][0]
  m = masks(idle)
  body = m['solid'] & ~m['red'] & ~m['gold']
  bot = np.where(body.any(axis=1))[0].max()
  xs = np.where(body[bot - 3:bot + 1].any(axis=0))[0]
  AX, AY = (xs.min() + xs.max() + 1) / 2, CELL
  cx0 = crown(idle)[0]
  frames = []
  for strip, row in cs.items():
    for i, c in enumerate(row):
      ax = AX
      if strip == 'attack':
        d = crown(c)[0] - cx0
        if abs(d) > 6:
          ax = AX + d   # 칸 왼쪽으로 옮겨 그린 프레임: 모자가 서 있기와 같은 자리에 오게
      cr = crown(c)
      pts = {'blade': blade_line(c), 'mouth': np.array([cr[0] + MOUTH_FROM_CROWN[0], cr[1] + MOUTH_FROM_CROWN[1]])}
      frames.append(Frame(strip, i, c, ax, AY, pts))
  print(f'player anchor ({AX}, {AY}) cell px, crown x {cx0}')
  # 따로 그린 줄: 64px 칸으로 되돌려 같은 팔레트로 칠한다
  src = load(PLAYER['src']).reshape(-1, 4)
  base = np.unique(src[src[:, 3] > 0][:, :3], axis=0).astype(np.float64)
  raw = {name: extra_cells(path, n) for name, path, n, _ in EXTRA}
  pal = extra_palette(base, [c for v in raw.values() for c in v])
  dark_cx = lambda c: np.where(masks(c)['dark'])[1].mean() + 0.5   # 어두운 옷(갓 · 도포)의 가로 가운데
  d_idle = dark_cx(idle) - AX
  for name, _, n, how in EXTRA:
    cs2 = [quantize(rgb, A, pal) for rgb, A in raw[name]]
    if how == 'body':
      ax = float(np.median([dark_cx(c) for c in cs2])) - d_idle
    elif how == 'wall':
      def reach(c):   # 몸(낫날 · 낫자루 빼고)의 가장 오른쪽 — 벽을 짚은 손 · 무릎
        m = masks(c)
        return np.where((m['solid'] & ~m['red'] & ~m['gold']).any(axis=0))[0].max() + 1
      ax = float(np.median([reach(c) for c in cs2[1:]])) - HALF_W
    else:
      ax = dark_cx(cs2[how]) - d_idle
    for i, c in enumerate(cs2):
      cr = crown(c)
      pts = {'blade': None if name in NO_BLADE else blade_line(c), 'mouth': np.array([cr[0] + MOUTH_FROM_CROWN[0], cr[1] + MOUTH_FROM_CROWN[1]])}
      frames.append(Frame(name, i, c, ax, AY, pts))
    print(f'  {name}: {n} frames, anchor x {ax - EXTRA_PAD:.1f} (64px cell)')
  print(f'  palette {len(base)} + {len(pal) - len(base)} effect colors')
  return frames


def enemy_frames():
  cs = cells(ENEMY)
  # 기준점: 서 있기 그림의 두 다리(옷자락 아래 · 창대 빼고) 가운데
  idle = cs['idle'][0]
  m = masks(idle)
  legs = m['solid'] & (idle[..., 0] < 80) & (idle[..., 1] < 70)   # 어두운 바지 · 신
  bot = np.where(legs.any(axis=1))[0].max()
  band = legs[bot - 7:bot + 1]
  lab, n = nd.label(band)
  sizes = nd.sum(band, lab, range(1, n + 1))
  keep = np.isin(lab, [i + 1 for i, s in enumerate(sizes) if s >= 8])
  xs = np.where(keep.any(axis=0))[0]
  AX, AY = (xs.min() + xs.max() + 1) / 2, CELL
  frames = []
  for strip, row in cs.items():
    for i, c in enumerate(row):
      pts = {'tip': spear_tip(c, AX), 'pack': pack_point(c, AX), 'eye': eye_point(c, AX)}
      frames.append(Frame(strip, i, c, AX, AY, pts))
  print(f'enemy anchor ({AX}, {AY}) cell px')
  return frames


def pack(frames):
  # 선반 쌓기: 높이 순으로 줄을 채운다 (프레임 사이 1px)
  order = sorted(frames, key=lambda f: -f.img.shape[0])
  x = y = shelf = 0
  for f in order:
    h, w = f.img.shape[:2]
    if x + w + 1 > PACK_W:
      x, y, shelf = 0, y + shelf + 1, 0
    f.x, f.y = x, y
    x += w + 1
    shelf = max(shelf, h)
  H = y + shelf
  sheet = np.zeros((H, PACK_W, 4), np.uint8)
  for f in frames:
    h, w = f.img.shape[:2]
    sheet[f.y:f.y + h, f.x:f.x + w] = f.img
  return sheet


def recolor(sheet, new):
  out = sheet.copy()
  rgb = out[..., :3].astype(np.int32)
  for src, dst in zip(RED, new):
    hit = (out[..., 3] > 0) & (rgb == src).all(axis=2)
    out[hit, :3] = dst
  return out


def js_value(v):
  if isinstance(v, dict):
    return '{ ' + ', '.join(f'{k}: {js_value(x)}' for k, x in v.items()) + ' }'
  if isinstance(v, list):
    return '[' + ', '.join(js_value(x) for x in v) + ']'
  return str(int(v))


def write(spec, frames, sheet, out_root, keys, extra='', head=''):
  Image.fromarray(sheet, 'RGBA').save(out_root / spec['png'], optimize=True)
  strips = {}
  for f in frames:
    d = {'x': f.x, 'y': f.y, 'w': f.img.shape[1], 'h': f.img.shape[0], 'ax': f.ax, 'ay': f.ay}
    for k in keys:
      if k in f.rp:
        d[k] = f.rp[k]
    strips.setdefault(f.strip, []).append(d)
  lines = []
  for k, fr in strips.items():
    lines.append(f'    {k}: [')
    lines += [f'      {js_value(d)},' for d in fr]
    lines.append('    ],')
  out = f"""'use strict';
// 자동 생성 파일 — 손으로 고치지 말고 `python tools/build_sprite_sheets.py`로 다시 만든다.
// {spec['png']} ({sheet.shape[1]}×{sheet.shape[0]}) 안의 프레임: x · y · w · h = 시트 안 사각형, ax · ay = 기준점(몸 중심 · 발바닥)
{head}const {spec['const']} = {{
  src: '{spec['png']}',
  width: {sheet.shape[1]}, height: {sheet.shape[0]},{extra}
  strips: {{
{chr(10).join(lines)}
  }},
}};
"""
  (out_root / spec['js']).write_text(out, encoding='utf-8')
  print(spec['png'], f'{sheet.shape[1]}x{sheet.shape[0]}', (out_root / spec['png']).stat().st_size // 1024, 'KB /', spec['js'], len(frames), 'frames')


def preview(frames, sheet, path, keys):
  # 줄마다 프레임을 기준점 맞춰 나란히: 기준점(초록) · 낫날(노랑, 뿌리 빨강) · 입(하늘) · 창끝(흰) · 보일러(주황) · 눈(분홍)
  strips = {}
  for f in frames:
    strips.setdefault(f.strip, []).append(f)
  Z = 2
  cw = max(max(f.ax, f.img.shape[1] - f.ax) for f in frames) * 2 + 8
  up = max(f.ay for f in frames) + 6
  dn = max(f.img.shape[0] - f.ay for f in frames) + 6
  ncol = max(len(v) for v in strips.values())
  im = Image.new('RGBA', (cw * ncol * Z, (up + dn) * len(strips) * Z), (110, 118, 112, 255))
  dr = ImageDraw.Draw(im)
  for r, (k, fr) in enumerate(strips.items()):
    for i, f in enumerate(fr):
      ox, oy = i * cw + cw // 2, r * (up + dn) + up
      spr = Image.fromarray(f.img.astype(np.uint8), 'RGBA').resize((f.img.shape[1] * Z, f.img.shape[0] * Z), Image.Resampling.NEAREST)
      im.alpha_composite(spr, ((ox - f.ax) * Z, (oy - f.ay) * Z))
      P = lambda p: ((ox + p[0]) * Z, (oy + p[1]) * Z)
      dr.line([P([-13, 0]), P([13, 0])], fill=(60, 255, 90, 255), width=1)
      dr.line([P([0, 0]), P([0, -92])], fill=(60, 255, 90, 110), width=1)
      dot = lambda p, col, rad=4: dr.ellipse([P(p)[0] - rad, P(p)[1] - rad, P(p)[0] + rad, P(p)[1] + rad], outline=col, width=2)
      if 'blade' in f.rp:
        b = f.rp['blade']
        dr.line([P(b[0]), P(b[1]), P(b[2])], fill=(255, 240, 0, 255), width=2)
        dot(b[0], (255, 0, 0, 255))
      for key, col in (('mouth', (80, 220, 255, 255)), ('tip', (255, 255, 255, 255)), ('pack', (255, 150, 0, 255)), ('eye', (255, 120, 200, 255))):
        if key in f.rp:
          dot(f.rp[key], col)
  im.save(path)


if __name__ == '__main__':
  out_root = ROOT
  if '--out' in sys.argv:
    out_root = Path(sys.argv[sys.argv.index('--out') + 1])
    (out_root / 'asset').mkdir(parents=True, exist_ok=True)
    (out_root / 'js').mkdir(parents=True, exist_ok=True)
  pv = sys.argv[sys.argv.index('--preview') + 1] if '--preview' in sys.argv else None

  pf = player_frames()
  ps = pack(pf)
  write(PLAYER, pf, ps, out_root, ('blade', 'mouth'),
        head='// 점은 기준점에 대한 화면 좌표 (오른쪽을 볼 때): blade 낫날 [뿌리, 배, 끝] · mouth 입 (연기가 나오는 곳)\n')

  ef = enemy_frames()
  es = pack(ef)
  H = es.shape[0]
  blocks = [es if VARIANTS[v] is None else recolor(es, VARIANTS[v]) for v in VARIANTS]
  full = np.concatenate(blocks, axis=0)
  offs = ', '.join(f'{v}: {i * H}' for i, v in enumerate(VARIANTS))
  write(ENEMY, ef, full, out_root, ('tip', 'pack', 'eye'),
        extra=f'\n  // 색만 바꾼 세 벌이 위아래로 쌓여 있다: 같은 프레임 사각형의 y에 이 값을 더한다\n  variants: {{ {offs} }}, block: {H},',
        head='// 점은 기준점에 대한 화면 좌표 (오른쪽을 볼 때): tip 창끝 · pack 등에 멘 보일러 · eye 눈\n')
  if pv:
    Path(pv).mkdir(parents=True, exist_ok=True)
    preview(pf, ps, Path(pv) / 'pv_player.png', ('blade', 'mouth'))
    preview(ef, es, Path(pv) / 'pv_enemy.png', ('tip', 'pack', 'eye'))
    Image.fromarray(full, 'RGBA').save(Path(pv) / 'pv_enemy_sheet.png')
