# 스킨1 상단 키: 스킨2 처럼 "위 기호 + 아래 영문" 으로 다시 그리고 EJECT 를 더해 9개로
# 사용: python3 s1keys.py 원본.webp 결과.webp 글로우폴더
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont

src_py = open('prevnext.py', encoding='utf-8').read()
exec(src_py[:src_py.index('def rebuild')])

BOLD = '/usr/share/fonts/truetype/crosextra/Carlito-Bold.ttf'
INK = (14, 13, 12)
GREEN = np.array([170, 255, 60.0])
RED = np.array([255, 30, 20.0])

src, dst, gdir = sys.argv[1], sys.argv[2], sys.argv[3]

ORDER = ['rec', 'play', 'pause', 'stop', 'prev', 'rew', 'ff', 'next', 'eject']
LABEL = {'rec': 'REC', 'play': 'PLAY', 'pause': 'PAUSE', 'stop': 'STOP', 'prev': 'PREV', 'rew': 'REW', 'ff': 'FF', 'next': 'NEXT', 'eject': 'EJECT'}
SPAN = (78, 1282)
GAP = 9
Y0, Y1 = 114, 184                         # 키 줄 (그림자 포함)
KY, KH = 122, 44                          # 키 본체
EDGE, MX = 10, 5


def icon(kind, h):

    # 기호를 4배로 그려서 줄인다
    S = 4
    H = h * S
    W = {'rec': h, 'play': h, 'pause': h, 'stop': h, 'eject': int(h * 1.2)}.get(kind, int(h * 1.55)) * S
    im = Image.new('L', (W, H), 0)
    d = ImageDraw.Draw(im)

    if kind == 'rec':

        d.ellipse([0, 0, W - 1, H - 1], fill=255)

    elif kind == 'play':

        d.polygon([(W * 0.1, 0), (W * 0.1, H), (W, H / 2)], fill=255)

    elif kind == 'pause':

        bw = W * 0.34
        d.rectangle([W * 0.05, 0, W * 0.05 + bw, H - 1], fill=255)
        d.rectangle([W * 0.95 - bw, 0, W * 0.95, H - 1], fill=255)

    elif kind == 'stop':

        d.rectangle([W * 0.05, H * 0.05, W * 0.95, H * 0.95], fill=255)

    elif kind == 'eject':

        d.polygon([(0, H * 0.62), (W, H * 0.62), (W / 2, 0)], fill=255)
        d.rectangle([0, H * 0.76, W - 1, H - 1], fill=255)

    elif kind in ('rew', 'ff'):

        t = W / 2

        if kind == 'rew':

            d.polygon([(t, 0), (t, H), (0, H / 2)], fill=255)
            d.polygon([(W, 0), (W, H), (t, H / 2)], fill=255)

        else:

            d.polygon([(0, 0), (0, H), (t, H / 2)], fill=255)
            d.polygon([(t, 0), (t, H), (W, H / 2)], fill=255)

    else:

        return icon_layer(kind, h)

    return im.resize((W // S, h), Image.LANCZOS)


img = Image.open(src).convert('RGBA')
A = np.asarray(img).astype(float)

# 빈 키 틀: 지금 STOP 키 (기호 · 글자를 뺀 가운데 결을 넓혀 씀)
tpl = A[Y0:Y1, 988 - MX:988 + 142 + MX].copy()
erase_rows(A, SPAN[0] - MX - 2, SPAN[1] + MX + 2, Y0, Y1)

n = len(ORDER)
w = (SPAN[1] - SPAN[0] - GAP * (n - 1)) / n
f = ImageFont.truetype(BOLD, 16)
boxes = {}

for i, k in enumerate(ORDER):

    x = round(SPAN[0] + i * (w + GAP))
    kw = round(SPAN[0] + i * (w + GAP) + w) - x
    full = kw + 2 * MX
    K = make_key(tpl, EDGE + MX, full)
    Kimg = Image.fromarray(K.astype(np.uint8), 'RGBA')

    ic = icon(k, 13)
    tx = text_layer(None, LABEL[k], BOLD, 18)
    top = KY - Y0
    ix, iy = (full - ic.width) / 2, top + 5
    tx_x, tx_y = (full - tx.width) / 2, top + 19
    stamp(Kimg, ic, ix, iy, INK)
    stamp(Kimg, tx, tx_x, tx_y, INK)
    # 키 몸통(+아래 그림자)만 붙이고 둘레 바탕은 지운 결 그대로 둔다
    from PIL import ImageFilter
    mk_ = Image.new('L', Kimg.size, 0)
    ImageDraw.Draw(mk_).rounded_rectangle((MX - 2, top - 2, full - MX + 1, top + KH + 4), radius=6, fill=255)
    mk_ = np.asarray(mk_.filter(ImageFilter.GaussianBlur(1.2))).astype(float)[..., None] / 255.0
    A[Y0:Y1, x - MX:x - MX + full] = np.asarray(Kimg).astype(float) * mk_ + A[Y0:Y1, x - MX:x - MX + full] * (1 - mk_)
    boxes[k] = [x, KY, kw, KH]

    # 눌림 불빛: 키 상자 크기, 기호 자리만 색
    g = Image.new('L', (kw, KH), 0)
    g.paste(ic, (int(round(ix - MX)), int(round(iy - top))))
    a = np.asarray(g).astype(float) / 255.0
    col = RED if k == 'rec' else GREEN
    hot = a[..., None]
    rgb = col * (1 - hot * 0.25) + np.array([235, 255, 210.0]) * hot * 0.25
    out = np.dstack([rgb, np.clip(a * 1.7, 0, 1) * 255]).astype(np.uint8)
    Image.fromarray(out, 'RGBA').save(gdir + '/glow-' + k + '.png')

Image.fromarray(np.clip(A, 0, 255).astype(np.uint8), 'RGBA').save(dst, lossless=True)

for k in ORDER:

    print('            ' + k + ': ' + str(boxes[k]) + ',')
