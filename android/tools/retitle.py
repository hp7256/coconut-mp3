# 세로 스킨 맨 위 제목을 cocoNut MP3 로 바꾸기
# 원래 큰 제목(MP3 & YouTube PLAYER)을 금속 결 그대로 지우고 새 제목을 새긴다.
# 아래 작은 글자(DIGITAL ...)는 그대로 둔다. 몇 번 다시 돌려도 결과가 같다.
#
# 사용: python3 retitle.py ../web/skins

import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = sys.argv[1]
FONTS = '/usr/share/fonts/opentype/inter/'
TITLE = 'cocoNut MP3'

# 지울 곳 [x0, x1, y0, y1], 금속 결 세기, 글꼴, 글자 가운데 y, 글자 크기
SKINS = {
    'p1': ([205, 695, 11, 54], 0.3, 'InterDisplay-Black.otf', 31, 46),
    'p2': ([215, 730, 15, 56], 0.8, 'InterDisplay-BlackItalic.otf', 36, 46)
}


def erase(a, box, k, rng):

    x0, x1, y0, y1 = box
    w = x1 - x0
    t = np.linspace(0, 1, w)[:, None]

    for y in range(y0, y1):

        # 줄마다 양옆 금속색을 잇고, 왼쪽 깨끗한 곳의 결을 이어 붙인다
        left = np.median(a[y, x0 - 25:x0], 0)
        right = np.median(a[y, x1:x1 + 25], 0)
        base = left * (1 - t) + right * t
        strip = a[y, x0 - 60:x0] - np.median(a[y, x0 - 60:x0], 0)
        tex = np.concatenate([np.roll(strip, rng.integers(60), 0) for _ in range(w // 60 + 1)])[:w]

        a[y, x0:x1] = base + tex * k


def engrave(img, cx, cy, size, font):

    d = ImageDraw.Draw(img)
    f = ImageFont.truetype(FONTS + font, size)

    # 아래쪽 밝은 테두리 → 새긴 글자처럼
    d.text((cx, cy + 1.5), TITLE, font=f, fill=(245, 245, 245), anchor='mm')
    d.text((cx, cy), TITLE, font=f, fill=(22, 22, 24), anchor='mm')


for name, (box, k, font, cy, size) in SKINS.items():

    path = ROOT + '/' + name + '/skin.webp'
    src = Image.open(path).convert('RGB')
    a = np.array(src).astype(float)

    erase(a, box, k, np.random.default_rng(1))

    img = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
    cx = (box[0] + box[1]) // 2

    engrave(img, cx, cy, size, font)
    img.save(path, quality=92, method=6)

    print(name, 'ok')
