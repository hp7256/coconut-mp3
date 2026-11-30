# 스킨 1: 노브 둘레(톱니 테)를 정확한 원으로 새로 그린다
# 사용: python3 s1ring.py 원본.webp 결과.webp
import sys
import math
import numpy as np
from PIL import Image

src, dst = sys.argv[1], sys.argv[2]
A = np.asarray(Image.open(src).convert('RGBA')).astype(float)
CENTERS = [(1329.4, 274.3), (1469.3, 274.3)]
RC = 70.0                                # 이 안쪽 테를 지우고 새로 그림
FACE = 50.0                              # 노브 얼굴(덮개 그림) 반지름


def clear_rings(A, centers):

    # 줄마다 원들 밖 좌우 색을 이어 붙여 가로 결 그대로 지운다 (두 노브가 붙어 있으면 한 구간으로)
    ys = range(int(min(c[1] for c in centers) - RC) - 1, int(max(c[1] for c in centers) + RC) + 2)

    for y in ys:

        spans = []

        for cx, cy in centers:

            dy = y - cy

            if abs(dy) < RC + 1:

                hw = math.sqrt((RC + 1) ** 2 - dy * dy)
                spans.append([int(math.floor(cx - hw)) - 1, int(math.ceil(cx + hw)) + 1])

        spans.sort()
        merged = []

        for sp in spans:

            if merged and sp[0] <= merged[-1][1] + 3:

                merged[-1][1] = max(merged[-1][1], sp[1])

            else:

                merged.append(sp)

        for xl, xr in merged:

            l = A[y, xl - 2:xl + 1, :3].mean(0)
            r = A[y, xr:xr + 3, :3].mean(0)

            for x in range(xl + 1, xr):

                if all(math.hypot(x - cx, y - cy) > FACE - 2 for cx, cy in centers):

                    t = (x - xl) / (xr - xl)
                    A[y, x, :3] = l * (1 - t) + r * t


def ring_layer(cx, cy):

    S = 4
    half = int(RC + 4)
    size = 2 * half
    ox, oy = int(math.floor(cx)) - half, int(math.floor(cy)) - half
    yy, xx = np.mgrid[0:size * S, 0:size * S].astype(float)
    X = ox + (xx + 0.5) / S - cx
    Y = oy + (yy + 0.5) / S - cy
    r = np.hypot(X, Y)
    th = np.arctan2(Y, X)
    light = 0.5 + 0.5 * np.cos(th - math.radians(-120))          # 왼쪽 위 빛
    back = 0.3 * np.clip(np.cos(th - math.radians(60)), 0, 1) ** 2  # 오른쪽 아래 반사
    rgb = np.zeros(r.shape + (3,))
    al = np.zeros(r.shape)

    def put(mask, val, alpha=1.0):

        v = np.clip(val, 0, 255)
        rgb[mask] = np.stack([v * 1.0, v * 0.985, v * 0.96], -1)[mask]
        al[mask] = alpha if np.isscalar(alpha) else alpha[mask]

    # 그림자 (아래로 살짝)
    rs = np.hypot(X - 0.8, Y - 2.0)
    sm = (rs < 68.5) & (r >= 64.5)
    put(sm, np.full(r.shape, 20.0), np.clip((68.5 - rs) / 4, 0, 1) * 0.55)

    # 바깥 크롬 테
    m = (r >= 62.5) & (r < 65)
    t = (r - 62.5) / 2.5
    put(m, 90 + 165 * (0.2 + light * 0.8 + back) * (0.5 + 0.5 * np.sin(t * math.pi)))

    # 톱니 띠: 촘촘한 세로 홈, 빛 따라 밝기
    m = (r >= 55.5) & (r < 62.5)
    ridge = 0.5 + 0.5 * np.cos(th * 150)
    t = (r - 55.5) / 7
    edge = 0.75 + 0.25 * np.sin(t * math.pi)
    put(m, (55 + 175 * (0.25 + light * 0.75 + back) * (0.35 + 0.65 * ridge)) * edge)

    # 안쪽 크롬 턱
    m = (r >= 52.5) & (r < 55.5)
    t = (r - 52.5) / 3
    put(m, 95 + 160 * (0.2 + light * 0.8 + back) * (0.45 + 0.55 * np.sin(t * math.pi)))

    # 얼굴과 턱 사이 검은 틈
    m = (r >= FACE - 1.5) & (r < 52.5)
    put(m, np.full(r.shape, 14.0))

    rgba = np.dstack([rgb, al * 255])
    big = Image.fromarray(np.clip(rgba, 0, 255).astype(np.uint8), 'RGBA')

    return big.resize((size, size), Image.LANCZOS), (ox, oy)


base = A.copy()

clear_rings(base, CENTERS)

im = Image.fromarray(np.clip(base, 0, 255).astype(np.uint8), 'RGBA')

# 테는 바탕에 굽지 않고 따로 저장한다 (가운데 정확히, 148 x 148)
lay, pos = ring_layer(74.0, 74.0)
lay.save(dst.rsplit('/', 1)[0] + '/ring.png' if '/' in dst else 'ring.png')

im.save(dst, lossless=True)
