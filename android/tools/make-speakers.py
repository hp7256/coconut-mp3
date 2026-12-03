# 가로 스킨 1 · 2 의 스피커를 그림에서 떼어 낸다 (가로 화면에 꽉 채울 때 스피커가 타원이 되지 않게)
#   skins/land/<스킨>-spkL.webp · spkR.webp : 스피커 (테두리 링까지, 바깥은 투명)
#   skins/land/<스킨>-bgL.webp · bgR.webp   : 스피커 자리를 금속판으로 메운 조각 (스피커 밑에 깐다)
#   화면에서는 조각은 몸체와 함께 늘어나고, 스피커는 늘어난 만큼 되돌려 원래 모양으로 그린다 (android-api.js 의 SPEAKERS)
#   실행하면 android-api.js 에 넣을 자리 값을 출력한다
import cv2
import numpy as np
from PIL import Image

OUT = 'android/web/skins/land/'
PAD = 4                              # 스피커 그림: 링 바깥으로 조금 더 (가장자리는 흐리게 섞는다)
HOLES = {'skin1': 12, 'skin2': 12}    # 메울 자리: 링 바깥 그림자 · 빛 번짐까지 넉넉히

# 조각을 그려도 되는 세로 범위 (스킨 그림 y): 스킨 2 는 스피커 바로 위(426~431)에, 스킨 1 은 아래(888)에 판 경계선이 있다
CLIP = {'skin1': (0, 885), 'skin2': (432, 2000)}

# 조각을 그려도 되는 가로 범위 (스킨 그림 x): 스피커 바로 옆의 데크 · 재생목록 · 앨범 그림 테두리는 덮지 않는다
XCLIP = {
    'skin1': {'L': (0, 436), 'R': (1187, 9999)},
    'skin2': {'L': (0, 403), 'R': (1165, 9999)}
}

# 스킨 그림에서 잰 스피커 링: 중심 x, y, 가로 반지름, 세로 반지름
SPEAKERS = {
    'skin1': {'L': (216, 655, 196, 213), 'R': (1399, 657, 196, 209)},
    'skin2': {'L': (220.5, 616, 181, 181), 'R': (1344.5, 617, 177, 181)}
}


def ellipse(w, h, cx, cy, rx, ry, soft):

    # 가장자리가 soft px 에 걸쳐 흐려지는 타원 (0~1)
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    d = np.sqrt(((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2)

    return np.clip((1 - d) * min(rx, ry) / soft + 0.5, 0, 1)


def membrane(rgb, known):

    # 모르는 곳(known == 0)을 둘레의 색이 매끄럽게 이어지도록 채운다 (거친 크기에서 고운 크기로 퍼뜨리기)
    h, w = known.shape
    out = None

    for s in (16, 8, 4, 2, 1):

        size = (max(2, w // s), max(2, h // s))
        k = cv2.resize(known, size, interpolation=cv2.INTER_AREA)
        c = cv2.resize(rgb * known[..., None], size, interpolation=cv2.INTER_AREA) / np.maximum(k, 1e-3)[..., None]
        fixed = k > 0.999
        cur = c.copy() if out is None else cv2.resize(out, size, interpolation=cv2.INTER_LINEAR)

        if out is None:

            cur[~fixed] = c[fixed].mean(axis=0)

        for _ in range(400 if s > 1 else 150):

            cur = cv2.blur(cur, (3, 3))
            cur[fixed] = c[fixed]

        out = cur

    return out


for name, sides in SPEAKERS.items():

    skin = np.asarray(Image.open('renderer/skins/%s/skin.webp' % name).convert('RGBA')).astype(np.float32)
    H, W = skin.shape[:2]
    rng = np.random.default_rng(3)

    for side, (cx, cy, rx, ry) in sides.items():

        HOLE = HOLES[name]

        M = HOLE + 40                                                    # 둘레 금속을 넉넉히 함께 읽는다
        x0, y0 = max(0, int(cx - rx - M)), max(0, int(cy - ry - M))
        x1, y1 = min(W, int(cx + rx + M + 1)), min(H, int(cy + ry + M + 1))
        crop = skin[y0:y1, x0:x1].copy()
        h, w = crop.shape[:2]
        rgb = crop[..., :3]
        lum = rgb.mean(axis=2)

        # 금속판인 곳: 몸체 안이고, 스피커 자리 밖이고, 다른 칸(어두운 테두리 · 나사)이 아닌 곳
        hole = ellipse(w, h, cx - x0, cy - y0, rx + HOLE, ry + HOLE, 1) > 0.5
        metal = (crop[..., 3] > 250) & ~hole
        ref = np.median(rgb[metal], axis=0)
        metal &= np.abs(cv2.GaussianBlur(rgb, (0, 0), 3) - ref).max(axis=2) < 34
        metal = cv2.erode(metal.astype(np.uint8), np.ones((9, 9), np.uint8)) > 0

        # 1. 바탕 밝기: 둘레 금속의 색을 매끄럽게 이어 채운다 (어디서도 경계가 지지 않는다)
        base = membrane(cv2.GaussianBlur(rgb, (0, 0), 4), metal.astype(np.float32))

        # 2. 가로 결: 둘레 금속의 줄무늬(줄마다의 밝기 차이)를 그대로 이어 넣는다
        detail = lum - cv2.GaussianBlur(lum, (0, 0), 4)
        row = np.zeros(h, np.float32)                                    # 줄마다의 결 (그 줄 금속의 가운데 값)

        for y in range(h):

            if metal[y].sum() >= 40:

                row[y] = np.clip(np.median(detail[y][metal[y]]), -9, 9)

        grain = np.repeat(row[:, None], w, axis=1)
        grain += cv2.GaussianBlur(rng.normal(0, 1, (h, w)).astype(np.float32), (0, 0), sigmaX=14, sigmaY=0.6) * 9      # 짧은 가로 결
        fill = base + grain[..., None]

        # 스피커 (링 바깥 PAD 까지, 가장자리는 흐리게)
        bx0, by0 = int(cx - rx - PAD - 8) - x0, int(cy - ry - PAD - 8) - y0
        bx1, by1 = int(cx + rx + PAD + 9) - x0, int(cy + ry + PAD + 9) - y0
        bx0, by0 = max(0, bx0), max(0, by0)
        spk = crop.copy()
        spk[..., 3] *= ellipse(w, h, cx - x0, cy - y0, rx + PAD, ry + PAD, 4)
        Image.fromarray(np.clip(spk[by0:by1, bx0:bx1], 0, 255).astype(np.uint8)).save(OUT + '%s-spk%s.webp' % (name, side), 'WEBP', quality=92, method=6)
        print("%s %s spk: [%d, %d, %d, %d]" % (name, side, x0 + bx0, y0 + by0, min(w, bx1) - bx0, min(h, by1) - by0), end='   ')

        # 금속판 조각 (메운 자리보다 조금 넓게, 가장자리는 흐리게 둘레와 섞는다)
        bg = crop.copy()
        bg[..., :3] = fill
        # 스피커 자리는 다 덮고, 그 바깥은 금속판인 곳에서만 흐리게 섞는다
        inner = ellipse(w, h, cx - x0, cy - y0, rx + HOLE, ry + HOLE, 2)
        outer = ellipse(w, h, cx - x0, cy - y0, rx + HOLE + 6, ry + HOLE + 6, 10) * cv2.GaussianBlur(metal.astype(np.float32), (0, 0), 2)
        al = np.maximum(inner, outer)

        # 판 경계선(위 · 아래)은 덮지 않는다
        top, bottom = CLIP[name]
        al[:max(0, top - y0)] = 0
        al[max(0, bottom - y0):] = 0
        left, right = XCLIP[name][side]
        al[:, :max(0, left - x0)] = 0
        al[:, max(0, right - x0):] = 0
        bg[..., 3] = crop[..., 3] * al
        gx0, gy0 = max(0, int(cx - rx - HOLE - 14) - x0), max(0, int(cy - ry - HOLE - 14) - y0)
        gx1, gy1 = int(cx + rx + HOLE + 15) - x0, int(cy + ry + HOLE + 15) - y0
        Image.fromarray(np.clip(bg[gy0:gy1, gx0:gx1], 0, 255).astype(np.uint8)).save(OUT + '%s-bg%s.webp' % (name, side), 'WEBP', quality=92, method=6)
        print("bg: [%d, %d, %d, %d]" % (x0 + gx0, y0 + gy0, min(w, gx1) - gx0, min(h, gy1) - gy0))
