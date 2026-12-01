# 세로 스킨: 노브 둘레 테(눈금 포함)를 바탕 그림에서 오려 따로 띄운다
# 화면 꽉 채우기로 비율이 바뀌어도 테가 둥글게 보이도록 (앱이 ring 그림만 반대로 줄여 준다)
# 사용: python3 cut-rings.py   (한 번만 돌리는 도구, 스킨 폴더의 skin.webp 를 고친다)
import math
import os
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
WEB = os.path.join(HERE, '..', 'web', 'skins')

# 스킨, 노브 중심, 테 바깥 반지름, 오려 낼 그림 이름
KNOBS = {
    'p1': [(281.5, 1246.5, 70, 'ringT.png'), (630.5, 1246.5, 70, 'ringV.png')],
    'p2': [(260.0, 1322.0, 80, 'ringT.png'), (469.0, 1563.0, 124, 'ringV.png')]
}


def cut(A, cx, cy, R, name, folder):

    # 테 그림: 원 안쪽 원래 그림, 가장자리 1.5px 부드럽게
    half = int(math.ceil(R)) + 2
    x0, y0 = int(round(cx)) - half, int(round(cy)) - half
    size = half * 2
    yy, xx = np.mgrid[0:size, 0:size].astype(float)
    r = np.hypot(x0 + xx + 0.5 - cx, y0 + yy + 0.5 - cy)
    al = np.clip((R - r) / 1.5 + 0.5, 0, 1)
    out = A[y0:y0 + size, x0:x0 + size].copy()

    out[..., 3] = out[..., 3] * al
    Image.fromarray(out.astype(np.uint8), 'RGBA').save(os.path.join(folder, name))

    return x0, y0, size


def erase(A, cx, cy, R):

    # 원 안을 줄마다 좌우 바깥 색으로 이어 칠한다 (가로 결이 이어지게)
    RE = R + 1

    for y in range(int(cy - RE) - 1, int(cy + RE) + 2):

        dy = y + 0.5 - cy

        if abs(dy) >= RE:

            continue

        hw = math.sqrt(RE * RE - dy * dy)
        xl = int(math.floor(cx - hw)) - 1
        xr = int(math.ceil(cx + hw)) + 1
        l = A[y, xl - 3:xl + 1, :3].mean(0)
        rr = A[y, xr:xr + 4, :3].mean(0)

        for x in range(xl + 1, xr):

            t = (x - xl) / (xr - xl)
            A[y, x, :3] = l * (1 - t) + rr * t


for skin, knobs in KNOBS.items():

    folder = os.path.join(WEB, skin)
    path = os.path.join(folder, 'skin.webp')
    A = np.asarray(Image.open(path).convert('RGBA')).astype(float)

    for cx, cy, R, name in knobs:

        print(skin, name, cut(A, cx, cy, R, name, folder))

    for cx, cy, R, name in knobs:

        erase(A, cx, cy, R)

    Image.fromarray(np.clip(A, 0, 255).astype(np.uint8), 'RGBA').save(path, 'WEBP', quality=92, method=6)
