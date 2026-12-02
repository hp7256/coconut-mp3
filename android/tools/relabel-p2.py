# 세로 스킨 1(카세트, p2) 카세트 라벨 글자 MY MIXTAPE → OLD POPS
# 원래 글자를 라벨 결 그대로 지우고 새 글자를 비스듬히 쓴다. 몇 번 다시 돌려도 결과가 같다.
#
# 사용: python3 relabel-p2.py ../web/skins/p2/skin.webp

import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont

PATH = sys.argv[1]
TEXT = 'OLD POPS'
FONT = '/usr/share/fonts/opentype/inter/InterDisplay-ExtraBoldItalic.otf'
X0, X1, Y0, Y1 = 200, 394, 805, 845       # 지울 곳 (라벨 안)
TX, TY, SIZE = 207, 822, 34               # 글자 왼쪽 · 가운데 줄 · 크기

src = Image.open(PATH).convert('RGB')
a = np.array(src).astype(float)
rng = np.random.default_rng(7)
w = X1 - X0
t = np.linspace(0, 1, w)[:, None]

for y in range(Y0, Y1):

    left = np.median(a[y, X0 - 6:X0], 0)
    right = np.median(a[y, X1:X1 + 6], 0)
    strip = a[y, 400:460] - np.median(a[y, 400:460], 0)
    tex = np.concatenate([np.roll(strip, rng.integers(60), 0) for _ in range(w // 60 + 1)])[:w]

    a[y, X0:X1] = left * (1 - t) + right * t + tex * 0.6

img = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
ImageDraw.Draw(img).text((TX, TY), TEXT, font=ImageFont.truetype(FONT, SIZE), fill=(22, 20, 18), anchor='lm')
img.save(PATH, quality=92, method=6)
print('ok')
