# 스킨 1(라디오 붐박스) 튜닝 노브 옆 ▲ ▼ 버튼 정리
# 버튼 둘레의 네모난 얼룩을 금속판 결로 지우고, 버튼만 둥근 네모로 오려 조금 왼쪽(패널 테두리에서 떨어지게)에 다시 놓는다
#
# 한 번만 돌린다
# 사용: python3 fix-updown-skin1.py renderer/skins/skin1/skin.webp

import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

PATH = sys.argv[1]
DX = -7                                   # 왼쪽으로 옮기는 만큼
BTNS = [(1549, 237, 1595, 271), (1549, 279, 1595, 313)]
X0, X1, Y0, Y1 = 1540, 1600, 228, 440     # 지울 곳 (버튼 아래 밝은 세로 얼룩까지)
TEX = (1518, 1540)                        # 결을 빌려 올 깨끗한 금속판

img = Image.open(PATH).convert('RGBA')
a = np.array(img).astype(float)
parts = [img.crop(b) for b in BTNS]
rng = np.random.default_rng(5)
w = X1 - X0
n = TEX[1] - TEX[0]

# 1. 지우기: 줄마다 왼쪽 금속색 + 결 (오른쪽은 패널 테두리 바로 앞까지)
for y in range(Y0, Y1):

    left = np.median(a[y, TEX[0]:TEX[1], :3], 0)
    right = np.median(a[y, X1:X1 + 2, :3], 0)
    t = np.linspace(0, 1, w)[:, None] ** 4
    strip = a[y, TEX[0]:TEX[1], :3] - left
    tex = np.concatenate([np.roll(strip, rng.integers(n), 0) for _ in range(w // n + 1)])[:w]

    a[y, X0:X1, :3] = left * (1 - t) + right * t + tex * (1 - t)

out = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), 'RGBA')

# 2. 버튼만 둥근 네모로 오려 그림자와 함께 다시 놓는다
for b, p in zip(BTNS, parts):

    pw, ph = p.size
    m = Image.new('L', (pw * 4, ph * 4), 0)
    ImageDraw.Draw(m).rounded_rectangle((2, 2, pw * 4 - 3, ph * 4 - 3), 18, fill=255)
    m = m.resize((pw, ph), Image.LANCZOS)

    shadow = Image.new('RGBA', (pw + 8, ph + 8), (0, 0, 0, 0))
    sm = Image.new('L', (pw + 8, ph + 8), 0)
    sm.paste(m, (4, 6))
    sm = sm.filter(ImageFilter.GaussianBlur(2.5)).point(lambda v: v * 0.45)
    shadow.putalpha(sm)

    out.alpha_composite(shadow, (b[0] + DX - 4, b[1] - 4))
    out.paste(p, (b[0] + DX, b[1]), m)

out.save(PATH, quality=92, method=6)
print('ok')
