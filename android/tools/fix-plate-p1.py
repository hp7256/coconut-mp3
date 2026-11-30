# 세로 스킨 1 아래 금속판 (TUNING · VOLUME) 고치기
# 1. 노브 둘레의 네모난 얼룩(밝기가 다른 사각 테두리)을 지우고 금속 결로 다시 채운다
# 2. 노브(눈금 포함)를 키우고, TUNING 은 노브 왼쪽 · VOLUME 은 오른쪽으로 옮긴다
#
# 한 번만 돌린다 (돌린 그림에서 다시 돌리면 노브가 또 커진다)
# 사용: python3 fix-plate-p1.py ../web/skins/p1/skin.webp

import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

PATH = sys.argv[1]
BOLD = '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf'

Y0, Y1 = 1173, 1318                       # 금속판 안쪽 줄
SPANS = [(120, 440), (464, 800)]          # 다시 채울 곳 (가운데 세로줄 · 나사는 그대로)
TEX = (384, 444)                          # 결을 빌려 올 깨끗한 곳
KNOBS = [('TUNING', 281.5, 1252.5, 'left'), ('VOLUME', 630.5, 1252.5, 'right')]
R0 = 61                                   # 원래 노브(눈금까지) 반지름
K = 1.18                                  # 키우는 비율
CY = 1246                                 # 새 노브 가운데 줄

src = Image.open(PATH).convert('RGB')
a = np.array(src).astype(float)
rng = np.random.default_rng(3)


def refill():

    for y in range(Y0, Y1):

        strip = a[y, TEX[0]:TEX[1]] - np.median(a[y, TEX[0]:TEX[1]], 0)
        n = TEX[1] - TEX[0]

        for (x0, x1) in SPANS:

            w = x1 - x0
            t = np.linspace(0, 1, w)[:, None]
            left = np.median(a[y, x0 - 10:x0], 0)
            right = np.median(a[y, x1:x1 + 10], 0)
            tex = np.concatenate([np.roll(strip, rng.integers(n), 0) for _ in range(w // n + 1)])[:w]

            a[y, x0:x1] = left * (1 - t) + right * t + tex * 0.7


def knob(cx, cy):

    # 원래 노브를 둥글게 잘라 키운다 (가장자리는 부드럽게)
    r = R0
    big = int(round(2 * r * K))
    part = src.crop((int(cx - r), int(cy - r), int(cx + r), int(cy + r))).resize((big, big), Image.LANCZOS)
    m = Image.new('L', (big * 4, big * 4), 0)
    ImageDraw.Draw(m).ellipse((0, 0, big * 4 - 1, big * 4 - 1), fill=255)
    m = m.resize((big, big), Image.LANCZOS).filter(ImageFilter.GaussianBlur(1.2))

    return part, m


refill()

# 노브를 자르기 전에 원래 이름 글자(노브 위)를 지운다
clean = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))

for (_, cx, cy, _) in KNOBS:

    box = (int(cx - 45), 1174, int(cx + 45), 1194)
    src.paste(clean.crop(box), box[:2])

parts = [knob(cx, cy) for (_, cx, cy, _) in KNOBS]

out = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
d = ImageDraw.Draw(out)
f = ImageFont.truetype(BOLD, 19)
small = ImageFont.truetype(BOLD, 13)

for (name, cx, cy, side), (part, m) in zip(KNOBS, parts):

    big = part.size[0]
    out.paste(part, (int(round(cx - big / 2)), int(round(CY - big / 2))), m)

    rr = big / 2
    gap = rr + 16

    # 이름은 노브 옆 (TUNING 왼쪽, VOLUME 오른쪽)
    if side == 'left':

        d.text((cx - gap, CY), name, font=f, fill=(24, 24, 26), anchor='rm')

    else:

        d.text((cx + gap, CY), name, font=f, fill=(24, 24, 26), anchor='lm')

    d.text((cx - rr + 2, CY + rr - 14), 'MIN', font=small, fill=(24, 24, 26), anchor='rm')
    d.text((cx + rr - 2, CY + rr - 14), 'MAX', font=small, fill=(24, 24, 26), anchor='lm')

out.save(PATH, quality=92, method=6)
print('ok', int(round(2 * R0 * K)))
