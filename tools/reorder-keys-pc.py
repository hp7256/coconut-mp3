# PC 스킨 위쪽 버튼 순서 바꾸기: REC PLAY PAUSE STOP  ->  PLAY PAUSE STOP REC
# 사용: python3 reorder-keys-pc.py 스킨.webp 패딩 recx playx pausex stopx y w h
# (각 버튼 그림을 패딩까지 잘라 새 자리에 붙인다. 너비가 거의 같아 크기는 그대로)
import sys
from PIL import Image

src = sys.argv[1]
pad = int(sys.argv[2])
rec, play, pause, stop = [int(v) for v in sys.argv[3:7]]
y, w, h = [int(v) for v in sys.argv[7:10]]

im = Image.open(src).convert('RGBA')
old = {'rec': rec, 'play': play, 'pause': pause, 'stop': stop}
crops = {}

for k, x in old.items():

    crops[k] = im.crop((x - pad, y - pad, x + w + pad, y + h + pad))

slots = sorted(old.values())

for k, x in zip(['play', 'pause', 'stop', 'rec'], slots):

    im.paste(crops[k], (x - pad, y - pad))

im.save(src, lossless=True)
