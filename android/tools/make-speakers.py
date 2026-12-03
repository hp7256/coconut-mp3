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
HOLES = {'skin1': 20, 'skin2': 12}    # 메울 자리: 링 바깥으로 (위 · 옆). 스킨 1 은 링 둘레에 밝은 테가 20px 까지 번져 있다
SHADOW = 34                          # 링 아래로 드리운 그림자 길이 (메울 자리는 아래로 이만큼 더 길다)

# 조각을 그려도 되는 세로 범위 (스킨 그림 y): 스킨 2 는 스피커 바로 위(426~431)에, 스킨 1 은 아래(888)에 판 경계선이 있다
CLIP = {'skin1': (0, 885), 'skin2': (432, 2000)}

# 조각을 그려도 되는 가로 범위 (스킨 그림 x): 스피커 바로 옆의 데크 · 재생목록 · 앨범 그림 테두리는 덮지 않는다
# 몸체 가장자리 (스킨 그림 x): 스피커가 몸체 끝에 붙어 있어, 그쪽은 가장자리 모서리 그늘을 위아래로 그대로 이어 준다
EDGE = {
    'skin1': {'L': 8, 'R': 1607},
    'skin2': {'L': 27, 'R': 1536}
}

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
        fixed = k > (0.5 if s > 1 else 0.999)        # 거친 단계에서는 반 넘게 아는 칸도 둘레로 친다 (둘레가 얇아도 색이 끝까지 이어지게)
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
    HOLE = HOLES[name]
    rng = np.random.default_rng(3)

    for side, (cx, cy, rx, ry) in sides.items():

        # 메울 자리(타원): 위 · 옆은 HOLE, 아래는 그림자까지 SHADOW 만큼
        hx, hy, hcy = rx + HOLE + 2, ry + (HOLE + SHADOW) / 2, cy + (SHADOW - HOLE) / 2

        M = SHADOW + 40                                                    # 둘레 금속을 넉넉히 함께 읽는다
        x0, y0 = max(0, int(cx - rx - M)), max(0, int(cy - ry - M))
        x1, y1 = min(W, int(cx + rx + M + 1)), min(H, int(cy + ry + M + 1))
        crop = skin[y0:y1, x0:x1].copy()
        h, w = crop.shape[:2]
        rgb = crop[..., :3]
        lum = rgb.mean(axis=2)

        # 금속판인 곳: 몸체 안이고, 스피커 자리 밖이고, 다른 칸(어두운 테두리 · 나사)이 아닌 곳
        hole = ellipse(w, h, cx - x0, hcy - y0, hx, hy, 1) > 0.5
        metal = (crop[..., 3] > 250) & ~hole
        ref = np.median(rgb[metal], axis=0)
        # 그늘진 금속(둘레보다 어두운 곳)도 금속이다: 빼 버리면 메운 자리가 그 옆에서 밝게 떠 보인다
        #   다른 칸의 테두리 · 나사처럼 확 다른 것만 뺀다
        odd = np.abs(cv2.GaussianBlur(rgb, (0, 0), 3) - ref).max(axis=2) >= 62
        metal &= ~odd
        clipx, clipy = XCLIP[name][side], CLIP[name]
        metal[:, :max(0, clipx[0] - x0)] = False
        metal[:, max(0, clipx[1] - x0):] = False
        metal[:max(0, clipy[0] - y0)] = False
        metal[max(0, clipy[1] - y0):] = False
        metal = cv2.erode(metal.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0

        # 몸체 가장자리 띠 (모서리 그늘이 있는 15px 까지)
        ex = EDGE[name][side] - x0
        xs = np.arange(w, dtype=np.float32)
        ez = np.clip(1 - (np.abs(xs - ex) - 9) / 6, 0, 1)
        ez = (ez * ez * (3 - 2 * ez))[None, :]
        body = (crop[..., 3] > 250) & ~hole

        # 몸체 가장자리 옆의 나사: 메울 색을 읽을 때 빼고(나사 색이 번져 얼룩이 진다), 조각으로 덮지도 않는다
        screw = odd & body & (np.abs(xs - ex) > 14)[None, :]
        screw = cv2.dilate(screw.astype(np.uint8), np.ones((9, 9), np.uint8)) > 0
        body &= ~screw
        # 금속판 색만 읽는다 (가장자리 모서리의 어두운 그늘까지 읽으면 메운 자리 전체가 어둡게 물든다)
        #   나사 · 옆 칸 테두리 둘레 8px 도 뺀다 (흐리게 읽을 때 그 어두운 색이 섞여 들어온다)
        known = metal & ~(cv2.dilate(odd.astype(np.uint8), np.ones((17, 17), np.uint8)) > 0)

        # 1. 바탕 밝기: 둘레 금속의 색을 매끄럽게 이어 채운다 (어디서도 경계가 지지 않는다)
        base = membrane(cv2.GaussianBlur(rgb, (0, 0), 4), known.astype(np.float32))

        # 1-1. 몸체 가장자리 쪽은 세로로 잇는다: 스피커 위 · 아래의 같은 세로줄 색을 그대로 이어 모서리 그늘이 끊기지 않게
        vert = base.copy()

        for x in range(w):

            if ez[0, x] <= 0.02:

                continue

            ys = np.where(hole[:, x])[0]

            if not len(ys):

                continue

            t0, b0 = ys[0], ys[-1]
            # 구멍 바로 위 · 아래에서 가까운 몸체 색 5px (나사는 건너뛴다)
            ta = np.where(body[max(0, t0 - 40):max(1, t0 - 2), x])[0] + max(0, t0 - 40)
            ba = np.where(body[min(h - 1, b0 + 3):min(h, b0 + 41), x])[0] + min(h - 1, b0 + 3)
            top = rgb[ta[-5:], x]
            bot = rgb[ba[:5], x]

            if not len(top) and not len(bot):

                continue

            top = top.mean(axis=0) if len(top) else bot.mean(axis=0)
            bot = bot.mean(axis=0) if len(bot) else top
            k = ((np.arange(t0, b0 + 1) - t0) / max(1, b0 - t0))[:, None]
            vert[t0:b0 + 1, x] = top * (1 - k) + bot * k

        vert = cv2.GaussianBlur(vert, (0, 0), sigmaX=0.8, sigmaY=3)
        base = base * (1 - ez[..., None]) + vert * ez[..., None]

        # 2. 가로 결: 둘레 금속판의 진짜 결(잔무늬)을 줄 단위로 가져다 메운 자리에 이어 붙인다
        #   금속이 넉넉한 줄은 그 줄의 결을, 스피커에 가려 금속이 거의 없는 줄은 가까운 다른 줄의 결을 빌려 쓴다
        clean = known & (cv2.erode(known.astype(np.uint8), np.ones((1, 9), np.uint8)) > 0)
        detail = lum - cv2.GaussianBlur(lum, (0, 0), 4)
        lim = 2.5 * 1.48 * np.median(np.abs(detail[clean] - np.median(detail[clean])))
        # 점점이 튀는 줄(그림 압축 자국)은 빌려 쓰지 않는다
        rough = np.array([np.abs(np.diff(detail[y][clean[y]])).mean() if clean[y].sum() >= 60 else 1e9 for y in range(h)])
        calm = rough < 1.6 * np.median(rough[rough < 1e9])
        good = np.where(calm)[0]
        grain = np.zeros((h, w), np.float32)

        for y in range(h):

            gy = y if calm[y] else good[(y * 3) % len(good)]
            strip = np.clip(detail[gy][clean[gy]], -lim, lim)
            n = len(strip)
            idx = (np.arange(w) + int(rng.integers(0, n))) % (2 * n)             # 거울처럼 접어 가며 이어 붙인다
            idx = np.where(idx < n, idx, 2 * n - 1 - idx)
            grain[y] = strip[idx]

        grain = cv2.GaussianBlur(grain, (0, 0), sigmaX=1.5, sigmaY=0.6)
        fill = base + grain[..., None]

        # 스피커 (링 바깥 PAD 까지, 가장자리는 흐리게)
        bx0, by0 = int(cx - rx - PAD - 8) - x0, int(cy - ry - PAD - 8) - y0
        bx1, by1 = int(cx + rx + PAD + 9) - x0, int(cy + ry + SHADOW + 4) - y0
        bx0, by0 = max(0, bx0), max(0, by0)
        spk = crop.copy()
        # 링은 또렷하게, 아래로 드리운 그림자는 서서히 옅어지게 함께 담는다
        shade = ellipse(w, h, cx - x0, hcy - y0, rx - 10, hy - 12, 24)            # 옆으로는 번지지 않게 (옆 칸 테두리가 딸려 오지 않도록)
        spk[..., 3] *= np.maximum(ellipse(w, h, cx - x0, cy - y0, rx + PAD, ry + PAD, 4), shade)
        Image.fromarray(np.clip(spk[by0:by1, bx0:bx1], 0, 255).astype(np.uint8)).save(OUT + '%s-spk%s.webp' % (name, side), 'WEBP', quality=92, method=6)
        print("%s %s spk: [%d, %d, %d, %d]" % (name, side, x0 + bx0, y0 + by0, min(w, bx1) - bx0, min(h, by1) - by0), end='   ')

        # 금속판 조각 (메운 자리보다 조금 넓게, 가장자리는 흐리게 둘레와 섞는다)
        bg = crop.copy()
        bg[..., :3] = fill
        # 스피커 자리는 다 덮고, 그 바깥은 금속판인 곳에서만 흐리게 섞는다
        inner = ellipse(w, h, cx - x0, hcy - y0, hx, hy, 2)
        outer = ellipse(w, h, cx - x0, hcy - y0, hx + 6, hy + 6, 10) * cv2.GaussianBlur(metal.astype(np.float32), (0, 0), 2) * (1 - ez)
        al = np.maximum(inner, outer)

        # 판 경계선(위 · 아래)과 옆 칸 테두리는 덮지 않는다. 뚝 끊기지 않게 그 앞 10px 에서 서서히 옅어진다
        top, bottom = CLIP[name]
        left, right = XCLIP[name][side]
        ys = np.arange(h, dtype=np.float32) + y0
        xs2 = np.arange(w, dtype=np.float32) + x0
        fy = np.clip(np.minimum(ys - top, bottom - ys) / 10, 0, 1)
        fx = np.clip(np.minimum(xs2 - left, right - xs2) / 10, 0, 1)

        # 스피커 링이 그 경계에 바짝 붙은 곳은 링 자리만큼은 다 덮는다 (원래 타원 링이 남지 않게)
        ringm = ellipse(w, h, cx - x0, cy - y0, rx + 3, ry + 3, 2)
        hardy = ((ys >= top) & (ys < bottom)).astype(np.float32)
        hardx = ((xs2 >= left) & (xs2 < right)).astype(np.float32)
        al = np.maximum(al * fy[:, None] * fx[None, :], ringm * hardy[:, None] * hardx[None, :])
        al *= 1 - cv2.GaussianBlur(screw.astype(np.float32), (0, 0), 1.5)
        bg[..., 3] = crop[..., 3] * al
        gx0, gy0 = max(0, int(cx - hx - 14) - x0), max(0, int(hcy - hy - 14) - y0)
        gx1, gy1 = int(cx + hx + 15) - x0, int(hcy + hy + 15) - y0
        Image.fromarray(np.clip(bg[gy0:gy1, gx0:gx1], 0, 255).astype(np.uint8)).save(OUT + '%s-bg%s.webp' % (name, side), 'WEBP', quality=92, method=6)
        print("bg: [%d, %d, %d, %d]" % (x0 + gx0, y0 + gy0, min(w, gx1) - gx0, min(h, gy1) - gy0))
