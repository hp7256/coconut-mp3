# 세로 스킨 1(카세트, p2) 튜너: 왼쪽 TUNER 검은 칸을 좁힌다 (눈금 창은 그대로)
# 1. TUNER 글자를 지우고  2. 검은 칸 안의 세로 띠(S 칸)를 빼서 왼쪽 틀을 오른쪽으로 당기고
# 3. 왼쪽에 빈 곳은 금속 결로 채운 뒤  4. 글자를 새 칸 가운데에 다시 놓는다
#
# 한 번만 돌린다
# 사용: python3 narrow-tuner-p2.py ../web/skins/p2/skin.webp

import sys
import numpy as np
from PIL import Image

PATH = sys.argv[1]
S = 45                                    # 좁히는 만큼
Y0, Y1 = 1079, 1256                       # 틀 바깥 테두리 위 · 아래
EDGE = 14                                 # 틀 왼쪽 바깥 (여기부터 오른쪽으로 당긴다)
CUT = 50                                  # 빼낼 띠 시작 (왼쪽 둥근 모서리 다음)
LABEL = (52, 1145, 172, 1195)             # 안테나 그림 + TUNER 글자
IN0, IN1 = 1092, 1248                     # 검은 칸 위 · 아래
RIGHT = 186                               # 검은 칸 오른쪽 끝 (눈금 창 틀 앞)
K = 0.85                                  # 글자 줄이는 비율

src = Image.open(PATH).convert('RGB')
a = np.array(src).astype(float)
label = src.crop(LABEL)

# 1. 글자 지우기: 오른쪽 빈 세로줄(172)을 그대로 왼쪽으로 늘린다 (위 · 아래 테두리도 가로줄이라 그대로 이어진다)
for x in range(CUT, 172):

    a[Y0:Y1, x] = a[Y0:Y1, 172]

out = a.copy()

# 2. CUT..CUT+S 띠를 빼고 왼쪽(EDGE..CUT)을 오른쪽으로 S 만큼
out[Y0:Y1, EDGE + S:CUT + S] = a[Y0:Y1, EDGE:CUT]

# 3. 빈 곳(EDGE..EDGE+S): 바깥 테 바로 안쪽 금속(3..12)의 줄마다 색 + 결
rng = np.random.default_rng(2)
base = np.median(a[Y0:Y1, 3:12], 1)
dev = a[Y0:Y1, 3:12] - base[:, None]

for k in range(S):

    out[Y0:Y1, EDGE + k] = base + dev[:, rng.integers(9)] * 0.8

img = Image.fromarray(np.clip(out, 0, 255).astype(np.uint8))

# 4. 밝은 글자만 새 칸 가운데에
lw = int(label.width * K)
lh = int(label.height * K)
small = label.resize((lw, lh), Image.LANCZOS)
mask = small.convert('L').point(lambda v: max(0, min(255, (v - 40) * 2)))
cx = (CUT + S + RIGHT) / 2
cy = (LABEL[1] + LABEL[3]) / 2

img.paste(small, (int(cx - lw / 2), int(cy - lh / 2)), mask)
img.save(PATH, quality=92, method=6)
print('ok', int(cx))
