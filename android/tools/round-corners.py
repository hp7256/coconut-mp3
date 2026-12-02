# 세로 스킨 네 모서리 바깥을 투명하게 (둥근 모서리를 깨끗하게)
# 원래 그림의 모서리 바깥에는 어두운 배경이나 바둑판 무늬가 남아 있어서 태블릿 · 밝은 여백에서 거칠게 보였다.
# 몸체 가장자리(왼 · 오 · 위 · 아래)와 모서리 대각선 위 경계점으로 모서리마다 둥근 반지름을 구하고,
# 그 둥근 사각형 밖을 투명하게 만든다 (4배로 그려 줄여서 경계가 부드럽다)
#
# 몇 번 다시 돌려도 결과가 같다
# 사용: python3 round-corners.py ../web/skins

import sys
import math
import numpy as np
from PIL import Image, ImageDraw

ROOT = sys.argv[1]
SS = 4

# 몸체 가장자리 [왼, 위, 오른쪽 끝(너비에서 뺄 값), 아래 끝(높이에서 뺄 값)]
# 모서리 대각선에서 배경이 끝나는 곳 { TL, TR, BL, BR }
SKINS = {
    'p1': {'edge': [5, 1, 5, 5], 'diag': {'TL': 15, 'TR': 16, 'BL': 16, 'BR': 17}},
    'p2': {'edge': [0, 1, 0, 0], 'diag': {'TL': 8, 'TR': 8, 'BL': 18, 'BR': 18}}
}


def radius(a, b, t):

    # 가장자리 안쪽 거리 a, b 인 모서리에서 대각선 (t, t) 를 지나는 원의 반지름
    # (a + r - t)^2 + (b + r - t)^2 = r^2
    p = a - t
    q = b - t
    A = 1.0
    B = 2 * (p + q)
    C = p * p + q * q
    D = B * B - 4 * A * C

    return (-B + math.sqrt(D)) / 2


for name, cfg in SKINS.items():

    path = ROOT + '/' + name + '/skin.webp'
    img = Image.open(path).convert('RGBA')
    w, h = img.size
    l, t, r, b = cfg['edge']
    d = cfg['diag']
    rad = {
        'TL': radius(l, t, d['TL']),
        'TR': radius(r, t, d['TR']),
        'BL': radius(l, b, d['BL']),
        'BR': radius(r, b, d['BR'])
    }

    m = Image.new('L', (w * SS, h * SS), 0)
    dr = ImageDraw.Draw(m)
    x0, y0, x1, y1 = l * SS, t * SS, (w - r) * SS, (h - b) * SS

    dr.rectangle((x0, y0, x1, y1), fill=255)

    # 모서리마다 바깥을 지우고 원을 다시 그린다
    for key, (cx, cy, sx, sy) in {'TL': (x0, y0, 1, 1), 'TR': (x1, y0, -1, 1), 'BL': (x0, y1, 1, -1), 'BR': (x1, y1, -1, -1)}.items():

        R = rad[key] * SS
        bx = cx + sx * R
        by = cy + sy * R

        dr.rectangle((min(cx, bx), min(cy, by), max(cx, bx), max(cy, by)), fill=0)
        dr.ellipse((bx - R, by - R, bx + R, by + R), fill=255)

    # 원이 사각형 밖으로 나간 곳은 다시 자른다
    dr.rectangle((0, 0, w * SS, y0 - 1), fill=0) if y0 > 0 else None
    dr.rectangle((0, y1 + 1, w * SS, h * SS), fill=0) if y1 < h * SS else None
    dr.rectangle((0, 0, x0 - 1, h * SS), fill=0) if x0 > 0 else None
    dr.rectangle((x1 + 1, 0, w * SS, h * SS), fill=0) if x1 < w * SS else None

    img.putalpha(m.resize((w, h), Image.LANCZOS))
    img.save(path, quality=92, method=6)
    print(name, {k: round(v, 1) for k, v in rad.items()})
