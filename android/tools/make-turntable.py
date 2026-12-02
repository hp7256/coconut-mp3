# 세로 스킨 1 턴테이블 (재생목록 자리) 만들기
# 사용자 그림에서 턴테이블 판만 잘라 내고, 돌아갈 LP 가운데 딱지(라벨)를 따로 둥글게 잘라 낸다.
# 그림은 비스듬히 본 모습이라 라벨이 타원: 둥글게 펴서 자르고, 화면에서 다시 납작하게(scaleY) 보인다.
#
# 사용: python3 make-turntable.py 원본.png ../web/skins/p1

import sys
from PIL import Image, ImageDraw, ImageFilter

SRC = Image.open(sys.argv[1]).convert('RGB')
OUT = sys.argv[2]

CROP = (788, 58, 1804, 746)               # 턴테이블 판 (원본 좌표)
SIZE = (990, 666)                         # 저장 크기 (화면 495 x 333 의 2배)
LAB = (1215, 361.5, 140, 115.5)           # 라벨 가운데 x, y, 가로 · 세로 반지름 (검은 홈 조금 포함)

SRC.crop(CROP).resize(SIZE, Image.LANCZOS).save(OUT + '/turntable.webp', quality=90, method=6)

cx, cy, rx, ry = LAB
d = int(round(rx * 2))
lab = SRC.crop((int(cx - rx), int(cy - ry), int(cx + rx), int(cy + ry))).resize((d, d), Image.LANCZOS)

# 둥글게 오려 내기 (가장자리 부드럽게)
S = 4
m = Image.new('L', (d * S, d * S), 0)
ImageDraw.Draw(m).ellipse((S, S, d * S - S, d * S - S), fill=255)
m = m.resize((d, d), Image.LANCZOS).filter(ImageFilter.GaussianBlur(0.8))
lab.putalpha(m)
lab.save(OUT + '/lplabel.png')

print('ok', d)
