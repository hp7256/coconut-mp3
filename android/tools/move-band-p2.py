# 세로 스킨 1(카세트, p2) BAND FM · AM 버튼을 아래로 내려 ◀ ▶ 버튼과 위쪽을 맞추고
# BAND 글자는 주파수 표시창 높이 가운데로 옮긴다
#
# 한 번만 돌린다
# 사용: python3 move-band-p2.py ../web/skins/p2/skin.webp

import sys
import numpy as np
from PIL import Image, ImageFilter

PATH = sys.argv[1]
D = 27                                    # 버튼을 내리는 만큼 (◀ ▶ 위쪽과 맞춘다)
BTN = (646, 1290, 856, 1356)              # FM · AM 버튼 (그림자 포함)
LBL = (700, 1264, 800, 1292)              # BAND 글자
X0, X1 = 640, 864                         # 지울 곳 (금속판으로 다시 채움)
Y0, Y1 = 1260, 1386
LBL_CY = 1292                             # BAND 글자 새 가운데 줄 (주파수 표시창 가운데)

src = Image.open(PATH).convert('RGB')
a = np.array(src).astype(float)
btn = src.crop(BTN)
lbl = src.crop(LBL)

# 1. 지우기: 줄마다 양옆 금속색을 잇고 오른쪽 깨끗한 곳(866..884)의 결을 얹는다
rng = np.random.default_rng(4)
w = X1 - X0
t = np.linspace(0, 1, w)[:, None]

for y in range(Y0, Y1):

    left = np.median(a[y, X0 - 8:X0], 0)
    right = np.median(a[y, X1:X1 + 8], 0)
    strip = a[y, 866:884] - np.median(a[y, 866:884], 0)
    tex = np.concatenate([np.roll(strip, rng.integers(18), 0) for _ in range(w // 18 + 1)])[:w]

    a[y, X0:X1] = left * (1 - t) + right * t + tex * 0.7

img = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))

# 2. 버튼을 D 만큼 아래에 (가장자리는 부드럽게)
m = Image.new('L', btn.size, 0)
m.paste(255, (3, 3, btn.size[0] - 3, btn.size[1] - 3))
m = m.filter(ImageFilter.GaussianBlur(2))

img.paste(btn, (BTN[0], BTN[1] + D), m)

# 3. BAND 글자: 어두운 글자만 얹는다
lm = lbl.convert('L').point(lambda v: max(0, min(255, (75 - v) * 5)))

img.paste(lbl, (LBL[0], int(LBL_CY - lbl.size[1] / 2)), lm)
img.save(PATH, quality=92, method=6)
print('ok')
