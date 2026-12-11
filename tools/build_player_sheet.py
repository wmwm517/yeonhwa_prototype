# 연호 스프라이트 시트를 게임 크기로 줄여 한 장으로 묶는다.
#   python tools/build_player_sheet.py            → asset/player_sheet.png · js/player_frames.js
#   python tools/build_player_sheet.py --preview DIR   (+ 프레임마다 기준점 · 낫날 · 대통을 표시한 확인용 그림)
# 그 다음 `node tools/embed_assets.mjs`로 data URI를 다시 만든다.
#
# 원본(asset/player_*.png)은 시트마다 그린 배율이 다르다 (칸 352~1024px, 키 200~900px). 모자 챙 폭이 어느 그림에서나
# 같은 크기라는 점을 이용해 배율을 맞추고(TARGET_BRIM), 넓이 평균으로 줄인다 — 서 있을 때 키 ≈ 116px (예전 64×64 ×2와 같은 키).
# 프레임마다 기준점(발 · 몸 중심)과, 게임이 쓰는 점(낫날 뿌리→배→끝, 곰방대 대통, 입)을 기준점에 대한 좌표로 내보낸다.
# 필요: Python 3 · Pillow · numpy · scipy
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

ROOT = Path(__file__).resolve().parent.parent
OUT_PNG = 'asset/player_sheet.png'
OUT_JS = 'js/player_frames.js'
TARGET_BRIM = 40      # 게임 화면에서 모자 챙 폭(px)
BRIM_PER_CELL = 0.305  # 칸 크기에 대한 챙 폭 (모자가 기울어 잴 수 없는 시트 — 벽타기 · 죽음 — 는 이 비율로)
PACK_W = 1024
# 모자 꼭대기 가운데에서 입까지 (서 있는 그림 기준, 벽타기는 모자가 뒤로 젖혀져 얼굴이 왼쪽 아래)
MOUTH_FROM_CROWN = {'*': (5, 32), 'wall': (-37, 40), 'death': (-8, 30)}

# 시트: 칸 크기(정사각) · 프레임 수 · 배율을 잴 방법(brim: 챙 폭 / cell: 칸 크기)
GRID = {
  'base':  ('asset/player_v2.png',      1024, 1, 'brim'),
  'idle':  ('asset/player_idle.png',     512, 4, 'brim'),
  'walk':  ('asset/player_walking.png',  352, 8, 'brim'),
  'jump':  ('asset/player_jump.png',     512, 4, 'brim'),
  'smoke': ('asset/player_smoke.png',    352, 8, 'brim'),
  'wall':  ('asset/player_wall.png',     416, 6, 'cell'),
  'death': ('asset/player_death.png',    416, 6, 'cell'),
  'parry': ('asset/player_parring.png',  512, 4, 'brim'),
  'blow':  ('asset/player_blow.png',     416, 6, 'brim'),   # 돌진 일격: 준비 · 달려듦 2 · 꿰뚫어 베기 · 마무리 2
  'djump': ('asset/player_doublejump.png', 416, 6, 'brim'), # 2단 점프: 발밑 바람 고리 · 웅크림 · 공중제비 · 펼침 · 내려섬 2
  'revive': ('asset/player_respawn.png', 416, 6, 'brim'),  # 다시 일어섬: 무릎 꿇음 2 · 낫을 짚음 · 일어섬 · 선 자세 2
}
ATTACK = 'asset/player_attack.png'   # 3줄(1·2·3타) × 5프레임, 칸 간격이 고르지 않아 덩어리로 나눈다
ATTACK_ROWS = [(0, 240), (240, 470), (470, 704)]

# 곰방대 대통이 보이는 프레임 (smoke 시트) — 연기가 나오는 곳
PIPE_FRAMES = {'smoke': [1, 2, 3, 4, 5]}
# 낫날을 찾지 않는 시트 (공격은 궤적도 붉다)
NO_BLADE = {'attack1', 'attack2', 'attack3', 'blow'}


def rgba(path):
  return np.array(Image.open(ROOT / path).convert('RGBA')).astype(np.int32)


def masks(a):
  r, g, b, al = a[..., 0], a[..., 1], a[..., 2], a[..., 3]
  lum = (r + g + b) / 3
  return {
    'solid': al > 128,
    'dark': (al > 128) & (lum < 45),
    'red': (al > 160) & (r > 150) & (g < 80) & (b < 90) & (r - g > 100),
    # 금장식 · 놋쇠 (붉은 날의 밝은 결은 g가 r의 절반쯤이라 빠진다)
    'gold': (al > 160) & (r > 120) & (g > 0.6 * r) & (b < 0.65 * g) & (r - b > 60),
  }


def longest_run(row):
  best = cur = 0
  for v in row:
    cur = cur + 1 if v else 0
    best = max(best, cur)
  return best


def brim_width(a):
  # 모자 챙: 몸 위쪽 30% 안에서 가장 긴 어두운 가로줄
  m = masks(a)
  ys = np.where(m['solid'].any(axis=1))[0]
  if not len(ys):
    return 0
  top, bot = ys.min(), ys.max()
  return max(longest_run(m['dark'][y]) for y in range(top, top + max(1, int((bot - top) * 0.3))))


def clean(a, keep_near=0.12, corner=False):
  # 칸 경계 너머에서 번진 점 · 티끌을 지운다: 큰 덩어리와 그 근처(연기 가닥 등)만 남긴다.
  # corner: 시트의 마지막 칸 — 오른쪽 아래 구석의 잿빛 별(✦, 그림 생성 도구의 워터마크)도 지운다
  if corner:
    # 워터마크는 반투명한 흰 별 — 낫날 끝에 붙어 있어도 그 픽셀만 지운다 (오른쪽 아래 40%, 알파 < 110, 흰색)
    a = a.copy()
    h, w = a.shape[:2]
    reg = a[int(h * 0.6):, int(w * 0.6):]
    rgb = reg[..., :3]
    wm = (reg[..., 3] > 0) & (reg[..., 3] < 110) & (rgb.min(2) > 200)
    reg[wm] = 0
  al = a[..., 3] > 24
  lab, n = nd.label(al, structure=np.ones((3, 3)))
  if n == 0:
    return a
  areas = nd.sum(al, lab, range(1, n + 1))
  if corner:
    # 워터마크: 가장 큰 덩어리(몸)가 아니고, 칸의 오른쪽 아래에 있으며, 빛깔이 거의 없는(잿빛) 덩어리
    for i in range(n):
      if areas[i] == areas.max():
        continue
      cy, cx = nd.center_of_mass(al, lab, i + 1)
      if cx > a.shape[1] * 0.6 and cy > a.shape[0] * 0.6:
        px = a[lab == i + 1][:, :3].astype(float)
        if ((px.max(1) - px.min(1)) / np.maximum(px.max(1), 1)).mean() < 0.15:
          al = al & (lab != i + 1)
          areas[i] = 0
          a = a.copy()
          a[lab == i + 1] = 0
  big = [i + 1 for i, s in enumerate(areas) if s >= max(400, areas.max() * 0.02)]
  core = np.isin(lab, big)
  ys, xs = np.where(core)
  pad = int(max(a.shape[0], a.shape[1]) * keep_near)
  x0, x1, y0, y1 = xs.min() - pad, xs.max() + pad, ys.min() - pad, ys.max() + pad
  out = a.copy()
  for i, s in enumerate(areas):
    if i + 1 in big:
      continue
    if s < 6:
      out[lab == i + 1] = 0
      continue
    cy, cx = nd.center_of_mass(al, lab, i + 1)
    if not (x0 <= cx <= x1 and y0 <= cy <= y1):
      out[lab == i + 1] = 0
  return out


def feet_anchor(a):
  # 발: 붉은 날 · 금장식 · 흙먼지를 뺀 몸 덩어리의 맨 아래 8% 띠. 그 좌우 끝의 가운데 = 몸 중심, 맨 아래 = 발바닥
  m = masks(a)
  r, g, b = a[..., 0], a[..., 1], a[..., 2]
  dust = (r > 120) & (g > 100) & (b > 70) & (abs(r - g) < 40) & (a[..., 3] > 0) & (a[..., 3] < 230)
  body = m['solid'] & ~m['red'] & ~m['gold'] & ~dust
  lab, n = nd.label(body, structure=np.ones((3, 3)))
  areas = nd.sum(body, lab, range(1, n + 1))
  # 궤적이 몸을 가로지르면 몸이 여러 덩어리로 나뉜다 — 큰 덩어리는 모두 몸
  body = np.isin(lab, [i + 1 for i, s in enumerate(areas) if s >= areas.max() * 0.08])
  ys = np.where(body.any(axis=1))[0]
  top, bot = ys.min(), ys.max()
  band = body[bot - max(2, int((bot - top) * 0.08)):bot + 1]
  xs = np.where(band.any(axis=0))[0]
  return (xs.min() + xs.max()) / 2, bot + 1


def blade_line(a):
  # 낫날(가장 큰 붉은 덩어리): 주축 위로 뿌리 → 배 → 끝. 뿌리는 금장식(날 머리)에 가까운 쪽
  m = masks(a)
  lab, n = nd.label(m['red'], structure=np.ones((3, 3)))
  if n == 0:
    return None
  areas = nd.sum(m['red'], lab, range(1, n + 1))
  k = int(np.argmax(areas))
  if areas[k] < 300:
    return None
  ys, xs = np.where(lab == k + 1)
  P = np.stack([xs, ys], 1).astype(float)
  c = P.mean(0)
  u, s, vt = np.linalg.svd(P - c, full_matrices=False)
  ax = vt[0]
  t = (P - c) @ ax
  lo, hi = t.min(), t.max()
  pick = lambda q, w=0.08: P[(t >= lo + (hi - lo) * (q - w)) & (t <= lo + (hi - lo) * (q + w))].mean(0)
  e0, mid, e1 = pick(0.06), pick(0.5), pick(0.94)
  gy, gx = np.where(m['gold'])
  if len(gx):
    G = np.stack([gx, gy], 1).astype(float)
    d0 = np.min(np.hypot(*(G - e0).T))
    d1 = np.min(np.hypot(*(G - e1).T))
    if d1 < d0:
      e0, e1 = e1, e0
  return [e0, mid, e1]


def pipe_bowl(a):
  # 대통: 가장 오른쪽의 금빛 덩어리, 그 위쪽 가운데(담배를 담는 구멍)
  m = masks(a)
  lab, n = nd.label(m['gold'], structure=np.ones((3, 3)))
  best = None
  for i in range(1, n + 1):
    ys, xs = np.where(lab == i)
    if len(xs) < 15:
      continue
    if best is None or xs.max() > best[0]:
      best = (xs.max(), xs, ys)
  if best is None:
    return None
  _, xs, ys = best
  top = ys.min()
  sel = ys <= top + 2
  return np.array([xs[sel].mean(), top], float)


def shrink(a, s):
  # 넓이 평균으로 줄인다 (미리 곱한 알파 — 가장자리가 검게 번지지 않게), 알파는 살짝 단단하게
  im = Image.fromarray(a.astype(np.uint8), 'RGBA').convert('RGBa')
  w, h = max(1, round(a.shape[1] * s)), max(1, round(a.shape[0] * s))
  im = im.resize((w, h), Image.Resampling.BOX).convert('RGBA')
  out = np.array(im).astype(np.int32)
  al = out[..., 3]
  out[..., 3] = np.clip((al - 48) * 255 / (208 - 48), 0, 255)
  return out


class Frame:
  def __init__(self, strip, idx, src, scale, anchor, pts):
    self.strip, self.idx = strip, idx
    self.scale = scale
    self.anchor = anchor           # 원본 칸 좌표의 기준점 (몸 중심 x, 발바닥 y)
    self.pts = pts                 # 원본 칸 좌표의 점들 { blade: [..], pipe: p, mouth: p }
    img = shrink(src, scale)
    ys, xs = np.where(img[..., 3] > 0)
    x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    self.img = img[y0:y1, x0:x1]
    self.ax = round(anchor[0] * scale - x0)
    self.ay = round(anchor[1] * scale - y0)
    # 점은 바로 기준점에 대한 게임 좌표로
    self.rp = {k: ([self.rel(q) for q in v] if k == 'blade' else self.rel(v)) for k, v in pts.items()}
    # 입: 모자 꼭대기(가장 위 어두운 줄의 가운데)에서 시트마다 정한 만큼 — 붉은 눈은 낫날 · 불씨와 헷갈려 쓰지 않는다
    im = self.img
    dark = (im[..., 3] > 128) & (im[..., :3].mean(axis=2) < 45)
    top = np.where(dark.any(axis=1))[0].min()
    xs = np.where(dark[top:top + 4].any(axis=0))[0]
    crown = ((xs.min() + xs.max()) / 2 - self.ax, top - self.ay)
    off = MOUTH_FROM_CROWN.get(strip, MOUTH_FROM_CROWN['*'])
    self.rp['mouth'] = [round(crown[0] + off[0]), round(crown[1] + off[1])]

  def rel(self, p):
    # 원본 좌표 → 기준점에 대한 게임 좌표 (오른쪽을 볼 때)
    return [round((p[0] - self.anchor[0]) * self.scale), round((p[1] - self.anchor[1]) * self.scale)]


def grid_frames():
  frames = []
  for strip, (path, cell, n, how) in GRID.items():
    a = rgba(path)
    cells = [clean(a[:cell, i * cell:(i + 1) * cell], corner=i == n - 1) for i in range(n)]
    if how == 'brim':
      bw = np.median([brim_width(c) for c in cells])
    else:
      bw = BRIM_PER_CELL * cell
    s = TARGET_BRIM / bw
    # 칸 안의 기준점은 시트마다 하나 (원본이 칸에 맞춰 그려져 있다): 발바닥 = 가장 아래, 몸 중심 = 프레임들의 발 가운데 중앙값
    feet = [feet_anchor(c) for c in cells]
    if strip == 'wall':
      # 벽타기: 왼쪽이 벽 (손 · 발이 닿는 곳). 기준점은 벽에서 몸 반폭(13px)만큼 안쪽
      xs = [np.where(c[..., 3] > 128)[1].min() for c in cells]
      ax = min(xs) + 13 / s
      ay = max(f[1] for f in feet)
    elif strip == 'jump':
      ax = np.median([f[0] for f in feet])
      ay = feet[0][1]      # 웅크린 첫 프레임이 땅을 딛는다
    elif strip == 'death':
      ax, ay = feet[0]     # 서 있는 첫 프레임 기준 (뒤로 쓰러진다)
    elif strip == 'djump':
      ax = np.median([feet[i][0] for i in (0, 3, 5)])   # 몸을 세운 프레임들의 발 가운데
      ay = feet[0][1]      # 발밑에 바람 고리가 이는 첫 프레임이 허공을 디딘 자리
    elif strip == 'revive':
      ax = feet[-1][0]     # 다 일어선 마지막 프레임이 서 있기(idle)와 같은 자리에 오도록
      ay = None            # 발바닥은 프레임마다 — 무릎 꿇은 프레임도 땅에 닿는다
    else:
      ax = np.median([f[0] for f in feet])
      ay = max(f[1] for f in feet)
    for i, c in enumerate(cells):
      pts = {}
      if strip not in NO_BLADE:
        bl = blade_line(c)
        if bl is not None:
          pts['blade'] = bl
      if i in PIPE_FRAMES.get(strip, []):
        p = pipe_bowl(c)
        if p is not None:
          pts['pipe'] = p
      frames.append(Frame(strip, i, c, s, (ax, feet[i][1] if ay is None else ay), pts))
    print(f'{strip:8s} cell {cell} brim {bw:.0f} scale {s:.4f} anchor ({ax:.0f},{"each" if ay is None else round(ay)})')
  return frames


def attack_frames():
  a = rgba(ATTACK)
  a = clean(a, keep_near=0.0)   # 왼쪽 위 구석의 티끌
  frames = []
  for row, (y0, y1) in enumerate(ATTACK_ROWS):
    band = a[y0:y1]
    al = band[..., 3] > 24
    lab, n = nd.label(al, structure=np.ones((3, 3)))
    areas = nd.sum(al, lab, range(1, n + 1))
    keep = np.isin(lab, [i + 1 for i, s in enumerate(areas) if s >= 60])
    occ = keep.any(axis=0)
    segs, s0 = [], None
    for x, v in enumerate(occ):
      if v and s0 is None:
        s0 = x
      if (not v or x == len(occ) - 1) and s0 is not None:
        segs.append([s0, x])
        s0 = None
    # 가까운 조각(떨어진 궤적 끝 등)은 앞 프레임에 붙인다
    merged = []
    for sg in segs:
      if merged and sg[0] - merged[-1][1] < 14:
        merged[-1][1] = sg[1]
      else:
        merged.append(sg)
    merged = [sg for sg in merged if sg[1] - sg[0] > 40]
    assert len(merged) == 5, (row, merged)
    cells = []
    for x0, x1 in merged:
      c = np.zeros_like(band)
      m = keep.copy()
      m[:, :x0] = False
      m[:, x1 + 1:] = False
      c[m] = band[m]
      cells.append(c)
    bws = [brim_width(c[:, max(0, x0 - 10):x1 + 10]) for c, (x0, x1) in zip(cells, merged)]
    frames.append((row, cells, bws, merged))
  bw = np.median([w for _, _, bws, _ in frames for w in bws[:3]])
  s = TARGET_BRIM / bw
  out = []
  for row, cells, bws, merged in frames:
    strip = f'attack{row + 1}'
    feet = [feet_anchor(c) for c in cells]
    ground = np.median([f[1] for f in feet])
    for i, c in enumerate(cells):
      fx, fy = feet[i]
      # 공중 프레임(발이 땅보다 많이 위)은 발 높이를 그대로 — 3타의 도약
      ay = fy if ground - fy > 20 else ground
      out.append(Frame(strip, i, c, s, (fx, ay), {}))
    print(f'{strip:8s} brims {bws} scale {s:.4f} feet {[(round(f[0]), round(f[1])) for f in feet]}')
  return out


def pack(frames):
  # 선반 쌓기: 높이 순으로 줄을 채운다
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


def write(frames, sheet):
  # 256색 팔레트 (디더링 없음) — 줄인 그림은 색이 많지만 눈에 띄는 차이 없이 파일이 1/5로 준다
  im = Image.fromarray(sheet, 'RGBA').quantize(256, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE)
  im.save(ROOT / OUT_PNG, optimize=True)
  strips = {}
  for f in frames:
    d = {'x': f.x, 'y': f.y, 'w': f.img.shape[1], 'h': f.img.shape[0], 'ax': f.ax, 'ay': f.ay}
    for k in ('blade', 'pipe', 'mouth'):
      if k in f.rp:
        d[k] = f.rp[k]
    strips.setdefault(f.strip, []).append(d)

  def js(v):
    if isinstance(v, dict):
      return '{ ' + ', '.join(f'{k}: {js(x)}' for k, x in v.items()) + ' }'
    if isinstance(v, list):
      return '[' + ', '.join(js(x) for x in v) + ']'
    return str(int(v))

  lines = []
  for k, fr in strips.items():
    lines.append(f'    {k}: [')
    lines += [f'      {js(d)},' for d in fr]
    lines.append('    ],')
  out = f"""'use strict';
// 자동 생성 파일 — 손으로 고치지 말고 `python tools/build_player_sheet.py`로 다시 만든다.
// {OUT_PNG} ({sheet.shape[1]}×{sheet.shape[0]}) 안의 프레임: x · y · w · h = 시트 안 사각형, ax · ay = 기준점(몸 중심 · 발바닥)
// 점은 기준점에 대한 화면 좌표 (오른쪽을 볼 때): blade 낫날 [뿌리, 배, 끝] · pipe 곰방대 대통 · mouth 입
const PLAYER_FRAMES = {{
  src: '{OUT_PNG}',
  width: {sheet.shape[1]}, height: {sheet.shape[0]},
  strips: {{
{chr(10).join(lines)}
  }},
}};
"""
  (ROOT / OUT_JS).write_text(out, encoding='utf-8')
  print(OUT_PNG, f'{sheet.shape[1]}x{sheet.shape[0]}', (ROOT / OUT_PNG).stat().st_size // 1024, 'KB /', OUT_JS, len(frames), 'frames')


def preview(frames, sheet, out_dir):
  # 줄마다 한 시트: 회색 바탕에 프레임을 기준점 맞춰 나란히, 기준점(초록) · 낫날(빨강→노랑) · 대통(주황) · 입(하늘)
  out_dir = Path(out_dir)
  out_dir.mkdir(parents=True, exist_ok=True)
  strips = {}
  for f in frames:
    strips.setdefault(f.strip, []).append(f)
  Z = 3
  for k, fr in strips.items():
    cw = max(max(f.ax, f.img.shape[1] - f.ax) for f in fr) * 2 + 8
    up = max(f.ay for f in fr) + 6
    dn = max(f.img.shape[0] - f.ay for f in fr) + 6
    im = Image.new('RGBA', (cw * len(fr) * Z, (up + dn) * Z), (110, 118, 112, 255))
    dr = ImageDraw.Draw(im)
    for i, f in enumerate(fr):
      ox, oy = i * cw + cw // 2, up
      spr = Image.fromarray(f.img.astype(np.uint8), 'RGBA').resize((f.img.shape[1] * Z, f.img.shape[0] * Z), Image.Resampling.NEAREST)
      im.alpha_composite(spr, ((ox - f.ax) * Z, (oy - f.ay) * Z))
      P = lambda p: ((ox + p[0]) * Z + Z // 2, (oy + p[1]) * Z + Z // 2)
      dr.line([P([-13, 0]), P([13, 0])], fill=(60, 255, 90, 255), width=1)
      dr.line([P([0, 0]), P([0, -100])], fill=(60, 255, 90, 120), width=1)
      if 'blade' in f.rp:
        b = f.rp['blade']
        dr.line([P(b[0]), P(b[1]), P(b[2])], fill=(255, 240, 0, 255), width=2)
        dr.ellipse([P(b[0])[0] - 4, P(b[0])[1] - 4, P(b[0])[0] + 4, P(b[0])[1] + 4], outline=(255, 0, 0, 255))
      if 'pipe' in f.rp:
        p = P(f.rp['pipe'])
        dr.ellipse([p[0] - 5, p[1] - 5, p[0] + 5, p[1] + 5], outline=(255, 150, 0, 255), width=2)
      if 'mouth' in f.rp:
        p = P(f.rp['mouth'])
        dr.ellipse([p[0] - 4, p[1] - 4, p[0] + 4, p[1] + 4], outline=(80, 220, 255, 255), width=2)
    im.save(out_dir / f'pv_{k}.png')
  Image.fromarray(sheet, 'RGBA').save(out_dir / 'pv_sheet.png')


if __name__ == '__main__':
  frames = grid_frames() + attack_frames()
  sheet = pack(frames)
  if '--preview' in sys.argv:
    preview(frames, sheet, sys.argv[sys.argv.index('--preview') + 1])
  else:
    write(frames, sheet)
