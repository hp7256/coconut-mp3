# 세로 스킨 1 (p2) 카세트 데크: PC 스킨 1 의 꺼내기(EJECT) 그림을 그대로 가져와 세로 화면 크기로 놓는다
#   PC 그림(renderer/skins/skin1/door-*.png, tools/make-door-ref.py 가 만든 것)을 p2 폴더로 복사하고,
#   스킨 그림(skin.webp)의 예전 데크 판을 금속판으로 메운 뒤 닫힌 데크를 그려 넣는다
#   실행하면 skins-portrait.js 에 넣을 door · reels 값을 출력한다. 여러 번 돌려도 결과가 같다 (원본: android/tools/p2-nodoor.webp)
import shutil

import numpy as np
from PIL import Image

SRC = 'renderer/skins/skin1/'
OUT = 'android/web/skins/p2/'
PLATE = (28, 728, 592, 1008)         # 스킨 그림에서 데크 판이 있는 자리 (x0, y0, x1, y1)

# PC 좌표 (renderer/skins.js 의 skin1.door · reels)
BAY = (440, 528, 340, 185)
DOOR = (454, 533, 312, 174)
TAPE = (476, 551, 268, 136)
REELS = ((528, 599), (641, 599))
REEL_S = 54
DROP, PERSP, EDGE = 22, 1492, 6.22

K = (PLATE[3] - PLATE[1]) / BAY[3]                                   # PC 1px = 세로 화면 K px (판 높이에 맞춘다)
X0 = round((PLATE[0] + PLATE[2]) / 2 - BAY[2] * K / 2)               # 판 가운데에
Y0 = PLATE[1]


def box(b):

    return [round(X0 + (b[0] - BAY[0]) * K, 2), round(Y0 + (b[1] - BAY[1]) * K, 2), round(b[2] * K, 2), round(b[3] * K, 2)]


for f in ('back', 'tape', 'frame', 'glass', 'edge', 'reel-l', 'reel-r'):

    shutil.copyfile(SRC + 'door-' + f + '.png', OUT + 'door-' + f + '.png')

# 예전 데크 판(나사 · 글자 · 테이프)을 걷어내고 금속판으로 메운다: 판 왼쪽 가장자리의 결을 가로로 늘인다
skin = np.asarray(Image.open('android/tools/p2-nodoor.webp').convert('RGBA')).copy()
rgb = skin[..., :3].astype(np.float32)
rng = np.random.default_rng(7)
w = PLATE[2] - PLATE[0]

for y in range(PLATE[1], PLATE[3]):

    base = rgb[y, PLATE[0] + 2:PLATE[0] + 9].mean(axis=0)
    n = rng.normal(0, 2.0, w).astype(np.float32)
    n = np.convolve(n, np.ones(25) / 25, mode='same') * 3
    rgb[y, PLATE[0]:PLATE[2]] = base + n[:, None]


def over(name, b):

    # 닫힌 모습 그려 넣기 (화면에서는 같은 그림이 같은 자리에 늘 겹쳐 있다)
    x, y, bw, bh = [int(round(v)) for v in b]
    im = np.asarray(Image.open(OUT + 'door-' + name + '.png').convert('RGBA').resize((bw, bh), Image.LANCZOS)).astype(np.float32)
    al = im[..., 3:4] / 255
    rgb[y:y + bh, x:x + bw] = rgb[y:y + bh, x:x + bw] * (1 - al) + im[..., :3] * al


over('back', box(BAY))
over('tape', box(TAPE))
over('frame', box(DOOR))
over('glass', box(DOOR))
skin[..., :3] = np.clip(rgb, 0, 255).astype(np.uint8)
Image.fromarray(skin).save(OUT + 'skin.webp', 'WEBP', quality=92, method=6)

print("door: { art: true, back: %s, box: %s, tape: %s, angle: 80, drop: %.1f, dropPow: 2.75, persp: %d, edge: %.2f }," % (box(BAY), box(DOOR), box(TAPE), DROP * K, round(PERSP * K), EDGE * K))

for (x, y), n in zip(REELS, 'lr'):

    b = box((x, y, REEL_S, REEL_S))
    print("{ img: 'door-reel-%s.png', x: %s, y: %s, s: %s }," % (n, b[0], b[1], b[2]))
