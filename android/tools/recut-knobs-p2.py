# 세로 스킨 2 노브 다시 자르기 (노브가 테두리 가운데에 오도록)
# 그림 속 노브 뚜껑이 테두리보다 약간 위 · 왼쪽으로 치우쳐 있어서,
# 뚜껑을 잘라 테두리 가운데에 맞춰 조금 키운 그림을 만든다 (밑의 원래 뚜껑을 덮는다).
#
# 사용: python3 recut-knobs-p2.py ../web/skins/p2

import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

DIR = sys.argv[1]
SKIN = Image.open(DIR + '/skin.webp').convert('RGBA')

# 이름, 뚜껑 가운데 · 반지름(그림), 새 반지름, 돌릴 각도, 둘레 어둡게
KNOBS = [
    ('knobT.png', 260, 1316, 50, 55, 0, True),
    ('knobV.png', 468, 1561, 92, 105, -26, True)
]


def disc(cx, cy, r, R, rot, rim):

    S = 4
    box = (cx - r, cy - r, cx + r, cy + r)
    cap = SKIN.crop(box).resize((2 * R * S, 2 * R * S), Image.LANCZOS)

    if rot:

        cap = cap.rotate(rot, resample=Image.BICUBIC)

    # 둥글게 오려 내기 (가장자리 부드럽게)
    m = Image.new('L', cap.size, 0)
    ImageDraw.Draw(m).ellipse((S, S, cap.size[0] - S, cap.size[1] - S), fill=255)
    m = m.filter(ImageFilter.GaussianBlur(S * 0.6))

    if rim:

        # 테두리와 사이의 어두운 틈처럼 보이게 가장자리를 어둡게
        dark = Image.new('RGBA', cap.size, (20, 16, 10, 255))
        edge = Image.new('L', cap.size, 0)
        d = ImageDraw.Draw(edge)
        d.ellipse((S, S, cap.size[0] - S, cap.size[1] - S), fill=255)
        d.ellipse((S * 4, S * 4, cap.size[0] - S * 4, cap.size[1] - S * 4), fill=0)
        edge = edge.filter(ImageFilter.GaussianBlur(S))
        cap = Image.composite(dark, cap, edge)

    cap.putalpha(m)

    return cap.resize((2 * R, 2 * R), Image.LANCZOS)


for (name, cx, cy, r, R, rot, rim) in KNOBS:

    disc(cx, cy, r, R, rot, rim).save(DIR + '/' + name)
    print(name, 2 * R)
