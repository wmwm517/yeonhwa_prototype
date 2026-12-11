"""asset/ui.png 를 게임 HUD용 조각으로 자른다.

실행:  python tools/slice_ui.py
출력:  asset/ui_slices/*.png  +  asset/ui_slices/layout.js (좌표 정보)

- ui_base.png        : HP/STEAM 채움을 지운 프레임, 두 모드 박스 모두 비활성 상태
- ui_base_bars.png   : ui_base에서 모드 박스 줄을 지운 것 (게임은 이것을 쓴다 — 좌클릭 낫 · 우클릭 연막)
- hp_fill.png        : 트랙 전체 길이로 늘린 HP 채움 (트랙 모양으로 마스킹)
- hp_fill_lag.png    : 피해 잔상용 밝은 HP 채움
- steam_fill.png     : STEAM 채움
- steam_fill_dry.png : 고갈 상태(회색) STEAM 채움
- mode_smoke_on.png  : 활성화된 '연막' 박스
- mode_scythe_on.png : 활성화된 '낫' 박스
UI 시안이 바뀌면 이 스크립트를 다시 돌리면 된다. 좌표가 크게 바뀌면 아래 상수를 조정.
"""
import json
import os

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "asset", "ui.png")
OUT = os.path.join(ROOT, "asset", "ui_slices")

# 원본(2172x724) 기준 좌표
HP_REGION = (640, 80, 1760, 165)       # x0, y0, x1, y1 — HP 트랙 탐색 범위 (x0 = 채움 시작)
HP_SEED = (1600, 120)
ST_REGION = (726, 195, 1680, 285)
ST_SEED = (1500, 240)
SMOKE_BOX = (352, 326, 790, 484)
SCYTHE_BOX = (1102, 326, 1530, 484)
TRACK = (20, 15, 12)


def lum(c):
    return 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]


def median(vals):
    s = sorted(vals)
    return s[len(s) // 2]


def scan_track(px, region, seed, half_h, is_wall):
    """열마다 트랙 중심선에서 위아래로 훑어 벽(검은 테두리선·갈색 프레임)까지의 구간을 구하고,
    테두리선 틈 때문에 튀는 값은 중앙값 필터로 다듬어 깨끗한 띠 모양 마스크를 만든다."""
    x0, y0, x1, y1 = region
    cx, cy = seed
    # 오른쪽 끝: 원본에서 트랙 오른쪽은 항상 비어 있으므로(어두운 색) 그 끝을 찾는다
    x_end = cx
    while x_end < x1 and 13 <= max(px[x_end, cy][:3]) < 48:
        x_end += 1
    cols = list(range(x0, x_end))
    tops, bots = [], []
    for x in cols:
        t = cy
        while t - 1 >= max(y0, cy - half_h) and not is_wall(px[x, t - 1]):
            t -= 1
        b = cy
        while b + 1 < min(y1, cy + half_h + 1) and not is_wall(px[x, b + 1]):
            b += 1
        tops.append(t)
        bots.append(b)
    k = 4
    mask = set()
    for i, x in enumerate(cols):
        lo, hi = max(0, i - k), min(len(cols), i + k + 1)
        t = median(tops[lo:hi])
        b = median(bots[lo:hi])
        for y in range(t, b + 1):
            mask.add((x, y))
    return mask


def clamp01(v):
    return 0.0 if v < 0 else 1.0 if v > 1 else v


def build_fill(img, mask, amount_fn, recolor=None):
    """mask 영역에서 채움 픽셀만 추출 → 트랙 전체 길이로 늘린 RGBA 텍스처."""
    px = img.load()
    xs = [p[0] for p in mask]
    ys = [p[1] for p in mask]
    bx0, by0, bx1, by1 = min(xs), min(ys), max(xs) + 1, max(ys) + 1
    # 원본 채움이 실제로 있는 가로 범위
    fill_cols = [x for (x, y) in mask if amount_fn(px[x, y]) > 0.6]
    fx0, fx1 = min(fill_cols), max(fill_cols) + 1
    src = Image.new("RGBA", (fx1 - fx0, by1 - by0), (0, 0, 0, 0))
    sp = src.load()
    for (x, y) in mask:
        if fx0 <= x < fx1:
            c = px[x, y]
            a = amount_fn(c)
            if a <= 0:
                continue
            # 트랙색을 빼서 순수 채움색 복원
            rgb = tuple(int(max(0, min(255, (c[i] - (1 - a) * TRACK[i]) / a))) for i in range(3))
            if recolor:
                rgb = recolor(rgb)
            sp[x - fx0, y - by0] = rgb + (int(a * 255),)
    full = src.resize((bx1 - fx0, by1 - by0), Image.BICUBIC)
    fp = full.load()
    for y in range(full.height):
        for x in range(full.width):
            if (x + fx0, y + by0) not in mask:
                fp[x, y] = (0, 0, 0, 0)
    return full, (fx0, by0)


def remap_box(img, box, lo, hi, l_lo, l_hi):
    crop = img.crop(box).convert("RGBA")
    cp = crop.load()
    for y in range(crop.height):
        for x in range(crop.width):
            c = cp[x, y]
            if c[3] == 0:
                continue
            t = clamp01((lum(c) - l_lo) / (l_hi - l_lo))
            cp[x, y] = tuple(int(lo[i] + (hi[i] - lo[i]) * t) for i in range(3)) + (c[3],)
    return crop


def bars_only(base, cut_x, cut_y):
    """모드 박스 줄(연막 · Q · 낫)을 지운 베이스 — 좌클릭 낫 · 우클릭 연막이라 모드 전환 창이 없다.
    cut_x 오른쪽 · cut_y 아래를 지우고, 꽃 장식 둘레의 검은 테두리는 구리색 그림에서 7px 안쪽만 남긴다
    (모드 박스 테두리와 이어져 있던 곳이 곧은 모서리로 잘려 보이지 않게)."""
    out = base.copy()
    px = out.load()
    W, H = out.size
    for y in range(cut_y, H):
        for x in range(cut_x, W):
            px[x, y] = (0, 0, 0, 0)
    x0, x1, y1 = cut_x - 70, cut_x, min(H, cut_y + 110)
    copper = [(x, y) for y in range(cut_y - 8, y1 + 8) for x in range(x0 - 8, x1)
              if 0 <= y < H and px[x, y][3] > 40 and lum(px[x, y]) > 90]
    for y in range(cut_y, y1):
        for x in range(x0, x1):
            c = px[x, y]
            if c[3] == 0 or lum(c) > 90:
                continue
            if not any(abs(cx - x) <= 7 and abs(cy - y) <= 7 for (cx, cy) in copper):
                px[x, y] = (0, 0, 0, 0)
    # 잘린 자리 바로 왼쪽은 14px에 걸쳐 옅어진다
    for y in range(cut_y, y1):
        for x in range(cut_x - 14, cut_x):
            c = px[x, y]
            if c[3]:
                px[x, y] = c[:3] + (int(c[3] * (cut_x - x) / 14),)
    return out


def main():
    os.makedirs(OUT, exist_ok=True)
    img = Image.open(SRC).convert("RGBA")
    px = img.load()

    # 트랙은 거의 검은 테두리선(max<13)으로 갈색 프레임과 분리되어 있다
    def hp_wall(c):
        if c[3] <= 200 or max(c[:3]) < 13:
            return True
        return max(c[:3]) >= 48 and c[1] >= c[0] * 0.6   # 빨강이 아닌 밝은 색 = 프레임

    def st_wall(c):
        if c[3] <= 200 or max(c[:3]) < 13:
            return True
        # 크림색 채움·트랙 혼합은 G/R ≥ 0.75, 갈색 프레임은 0.72~0.74
        return lum(c) > 40 and c[1] < c[0] * 0.75

    hp_mask = scan_track(px, HP_REGION, HP_SEED, 32, hp_wall)
    st_mask = scan_track(px, ST_REGION, ST_SEED, 34, st_wall)

    hp_amount = lambda c: clamp01((c[0] - 28) / (190 - 28))
    st_amount = lambda c: clamp01((lum(c) - 30) / (195 - 30))

    hp_fill, hp_pos = build_fill(img, hp_mask, hp_amount)
    hp_lag, _ = build_fill(img, hp_mask, hp_amount,
                           recolor=lambda c: tuple(int(c[i] * 0.35 + (255, 226, 214)[i] * 0.65) for i in range(3)))
    st_fill, st_pos = build_fill(img, st_mask, st_amount)
    st_dry, _ = build_fill(img, st_mask, st_amount,
                           recolor=lambda c: (int(lum(c) * 0.42),) * 2 + (int(lum(c) * 0.4),))

    # 베이스: 채움 지우기
    base = img.copy()
    bp = base.load()
    for (x, y) in hp_mask | st_mask:
        bp[x, y] = TRACK + (255,)
    # 띠 가장자리 바깥에 남은 원본 채움 잔여 픽셀 정리
    is_red = lambda c: c[0] > 60 and c[1] < c[0] * 0.6
    is_cream = lambda c: lum(c) > 40 and c[1] >= c[0] * 0.75
    for mask, is_fill in ((hp_mask, is_red), (st_mask, is_cream)):
        for (x, y) in mask:
            for dy in range(-10, 11):
                if (x, y + dy) not in mask and is_fill(bp[x, y + dy]):
                    bp[x, y + dy] = TRACK + (255,)

    # 모드 박스: 베이스에는 둘 다 비활성, 활성 버전은 따로
    smoke_on = img.crop(SMOKE_BOX)
    smoke_off = remap_box(img, SMOKE_BOX, (22, 18, 18), (182, 168, 158), 12, 255)
    scythe_on = remap_box(img, SCYTHE_BOX, (16, 12, 10), (255, 246, 227), 22, 178)
    base.paste(smoke_off, SMOKE_BOX[:2])

    # 내용 영역으로 자르기 (희미한 잡티 제외)
    alpha = base.split()[3].point(lambda a: 255 if a > 40 else 0)
    cx0, cy0, cx1, cy1 = alpha.getbbox()
    base = base.crop((cx0, cy0, cx1, cy1))

    def rel(p):
        return [p[0] - cx0, p[1] - cy0]

    base.save(os.path.join(OUT, "ui_base.png"))
    sx, sy = rel(SMOKE_BOX)
    bars_only(base, sx - 29, sy - 25).save(os.path.join(OUT, "ui_base_bars.png"))
    hp_fill.save(os.path.join(OUT, "hp_fill.png"))
    hp_lag.save(os.path.join(OUT, "hp_fill_lag.png"))
    st_fill.save(os.path.join(OUT, "steam_fill.png"))
    st_dry.save(os.path.join(OUT, "steam_fill_dry.png"))
    smoke_on.save(os.path.join(OUT, "mode_smoke_on.png"))
    scythe_on.save(os.path.join(OUT, "mode_scythe_on.png"))

    layout = {
        "base": [base.width, base.height],
        "hp": {"pos": rel(hp_pos), "size": [hp_fill.width, hp_fill.height]},
        "steam": {"pos": rel(st_pos), "size": [st_fill.width, st_fill.height]},
        "smokeBox": {"pos": rel(SMOKE_BOX), "size": [SMOKE_BOX[2] - SMOKE_BOX[0], SMOKE_BOX[3] - SMOKE_BOX[1]]},
        "scytheBox": {"pos": rel(SCYTHE_BOX), "size": [SCYTHE_BOX[2] - SCYTHE_BOX[0], SCYTHE_BOX[3] - SCYTHE_BOX[1]]},
        "qKey": {"pos": rel((828, 352)), "size": [100, 100]},
    }
    with open(os.path.join(OUT, "layout.js"), "w", encoding="utf-8") as f:
        f.write("// tools/slice_ui.py 가 생성한 파일 — 직접 수정하지 말 것\n")
        f.write("window.UI_LAYOUT = " + json.dumps(layout, indent=2) + ";\n")
    print(json.dumps(layout, indent=2))


if __name__ == "__main__":
    main()
