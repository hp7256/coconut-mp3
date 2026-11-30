# 세로 스킨 위쪽 버튼 줄 순서 바꾸기: PLAY PAUSE STOP REC PREV REW FF NEXT EJECT
# 세로 스킨 1(p2) 의 PREV · NEXT 화살표 끝에 세로줄을 그린다
#
# 한 번만 돌린다 (돌린 그림에서 다시 돌리면 순서가 또 바뀐다)
# 사용: python3 reorder-keys.py ../web/skins [p1 p2]

import sys
import numpy as np
from PIL import Image, ImageDraw

ROOT = sys.argv[1]
PAD = 4
ORDER = ['play', 'pause', 'stop', 'rec', 'prev', 'rew', 'ff', 'next', 'eject']

# 지금 그림의 버튼 자리 [x, y, w, h]
SKINS = {
    'p1': {
        'rec': [161, 98, 75, 55], 'play': [241, 98, 77, 55], 'pause': [323, 98, 75, 55],
        'stop': [403, 98, 77, 55], 'rew': [485, 98, 75, 55], 'ff': [565, 98, 77, 55],
        'prev': [646, 98, 76, 55], 'next': [726, 98, 77, 55], 'eject': [806, 98, 77, 55]
    },
    'p2': {
        'rec': [150, 139, 85, 73], 'play': [239, 139, 87, 73], 'pause': [329, 139, 88, 73],
        'stop': [419, 139, 87, 73], 'prev': [510, 139, 83, 73], 'rew': [596, 139, 74, 73],
        'ff': [673, 139, 73, 73], 'next': [750, 139, 75, 73], 'eject': [828, 139, 80, 73]
    }
}


def bars(img, keys):

    a = np.array(img.convert('L')).astype(int)
    d = ImageDraw.Draw(img)

    for name, side in (('prev', 'left'), ('next', 'right')):

        x, y, w, h = keys[name]
        top = y + 12
        bot = y + int(h * 0.48)
        left = x + 14
        part = a[top:bot, left:x + w - 14]
        ys, xs = np.nonzero(part < 70)

        if len(xs) == 0:

            continue

        x0 = left + xs.min()
        x1 = left + xs.max()
        y0 = top + ys.min()
        y1 = top + ys.max()
        bw = max(3, int(round((y1 - y0) * 0.16)))
        col = tuple(int(c) for c in np.array(img)[y0 + (y1 - y0) // 2, x0 + 3 if side == 'left' else x1 - 3])

        if side == 'left':

            d.rectangle((x0 - bw - 2, y0, x0 - 3, y1), fill=col)

        else:

            d.rectangle((x1 + 3, y0, x1 + bw + 2, y1), fill=col)


for name, keys in SKINS.items():

    if len(sys.argv) > 2 and name not in sys.argv[2:]:

        continue

    path = ROOT + '/' + name + '/skin.webp'
    src = Image.open(path).convert('RGB')
    out = src.copy()
    slots = sorted(keys.values(), key=lambda b: b[0])
    newkeys = {}

    for k, slot in zip(ORDER, slots):

        b = keys[k]
        part = src.crop((b[0] - PAD, b[1] - PAD, b[0] + b[2] + PAD, b[1] + b[3] + PAD))
        size = (slot[2] + PAD * 2, slot[3] + PAD * 2)

        if part.size != size:

            part = part.resize(size, Image.LANCZOS)

        out.paste(part, (slot[0] - PAD, slot[1] - PAD))
        newkeys[k] = slot

    if name == 'p2':

        bars(out, newkeys)

    out.save(path, quality=92, method=6)
    print(name, newkeys)
