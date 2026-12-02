# 세로 스킨 1(카세트, p2) 튜너: 왼쪽 TUNER 칸을 없애고 눈금창을 왼쪽 끝까지 늘린다
# 눈금창(틀 포함)을 가로로 늘려 TUNER 칸 자리를 덮는다. 늘린 비율은 skins-portrait.js 의 dial 값에 반영한다
#
# 한 번만 돌린다
# 사용: python3 widen-dial-p2.py ../web/skins/p2/skin.webp

import sys
from PIL import Image

PATH = sys.argv[1]
A, B = 190, 912                           # 지금 눈금창 왼쪽 · 오른쪽 (틀 포함)
A2 = 34                                   # 새 왼쪽 (바깥 검은 칸 여백만 남김)
Y0, Y1 = 1107, 1243                       # 바깥 검은 칸 위 · 아래

img = Image.open(PATH).convert('RGB')
win = img.crop((A, Y0, B, Y1)).resize((B - A2, Y1 - Y0), Image.LANCZOS)

img.paste(win, (A2, Y0))
img.save(PATH, quality=92, method=6)

k = (B - A2) / (B - A)
print('k', k, 'x -> ', A2, '+ (x -', A, ') *', k)
