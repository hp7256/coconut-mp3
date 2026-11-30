# 스킨2: 표시창 오른쪽을 D 만큼 줄이고, 볼륨 · 튜닝 노브를 같은 크기로 한 줄에 놓는다
# 사용: python3 twoknobs-skin2.py 원본.webp 결과.webp
import sys
import random
from PIL import Image, ImageDraw, ImageFilter, ImageFont

src, dst = sys.argv[1], sys.argv[2]
orig = Image.open(src).convert('RGBA')
im = orig.copy()

D = 130                                  # 표시창을 줄이는 폭
K = 0.75                                 # 노브 크기 비율
OC = (1419, 235)                         # 원래 볼륨 노브 중심
R = 110                                  # 눈금까지 포함한 반지름
C1 = (1252, 232)                         # 볼륨
C2 = (1424, 232)                         # 튜닝


def feather_rect(size, box, f):

    m = Image.new('L', size, 0)
    ImageDraw.Draw(m).rectangle(box, fill=255)

    return m.filter(ImageFilter.GaussianBlur(f))


# 2) 오른쪽 빈자리를 깨끗한 금속으로 채운다 (헤어라인은 가로 줄이라 가로로 늘린다)
x0, x1, y0, y1 = 1290 - D - 20, 1520, 121, 366
metal = orig.crop((1287, y0, 1301, y1)).resize((x1 - x0, y1 - y0), Image.BICUBIC)
noise = Image.new('L', metal.size)
random.seed(7)
noise.putdata([random.randint(118, 138) for _ in range(metal.size[0] * metal.size[1])])
noise = noise.resize((metal.size[0] // 6, metal.size[1])).resize(metal.size, Image.BICUBIC)
metal = Image.composite(metal, Image.new('RGBA', metal.size, (0, 0, 0, 255)), noise.point(lambda v: 255 - (128 - v) * 4))
layer = Image.new('RGBA', im.size, (0, 0, 0, 0))
layer.paste(metal, (x0, y0))
mask = feather_rect(im.size, (x0, y0 + 3, x1 - 3, y1 - 3), 1.5)
im = Image.composite(layer, im, mask)

# 1) 표시창 오른쪽 끝(MP3 · kbps · 버튼 · 테두리)을 왼쪽으로 옮긴다
strip = orig.crop((1040, 120, 1290, 366))
sm1 = Image.new('L', strip.size, 255)
for i in range(40):

    # 왼쪽 40픽셀은 서서히 섞어서 이음매가 안 보이게
    ImageDraw.Draw(sm1).line((i, 0, i, strip.size[1]), fill=int(255 * i / 40))

ImageDraw.Draw(sm1).rectangle((strip.size[0] - 4, 0, strip.size[0], strip.size[1]), fill=0)
sm1.paste(0, (strip.size[0] - 4, 0, strip.size[0], strip.size[1]))
im.paste(strip, (1040 - D, 120), sm1)

# 나사는 원래 것을 다시 얹는다
sm = Image.new('L', im.size, 0)
ImageDraw.Draw(sm).ellipse((1505 - 13, 135 - 13, 1505 + 13, 135 + 13), fill=255)
im = Image.composite(orig, im, sm.filter(ImageFilter.GaussianBlur(1.5)))

# 3) 노브 둘레: 정확한 원으로 새로 그린다 (그림자 · 크롬 테 · 눈금)
import math
import numpy as np

KR = 148 * K / 2                         # 노브 얼굴 반지름 (덮개 그림 크기)


def ring_layer(cx, cy):

    S = 4
    size = 200
    yy, xx = np.mgrid[0:size * S, 0:size * S].astype(float)
    xx = (xx + 0.5) / S - size / 2
    yy = (yy + 0.5) / S - size / 2
    r = np.hypot(xx, yy)
    th = np.arctan2(yy, xx)
    rgba = np.zeros((size * S, size * S, 4))

    # 바닥 그림자 (오른쪽 아래로 조금)
    rs = np.hypot(xx - 1.5, yy - 2.5)
    sh = np.clip((KR + 12 - rs) / 7, 0, 1) * 0.55
    rgba[..., :3] = 15
    rgba[..., 3] = sh

    # 크롬 테: 왼쪽 위가 밝고 오른쪽 아래가 어둡다, 가운데 줄이 가장 밝다
    r0, r1 = KR + 1.5, KR + 7.5
    inrim = (r >= r0) & (r <= r1)
    t = np.clip((r - r0) / (r1 - r0), 0, 1)
    prof = 0.55 + 0.45 * np.sin(t * math.pi)
    light = 0.5 + 0.5 * np.cos(th - math.radians(-130))
    light2 = 0.35 * np.clip(np.cos(th - math.radians(50)), 0, 1) ** 3
    v = 55 + 200 * (light * 0.9 + light2) ** 0.8 * prof
    rim = np.stack([v * 1.0, v * 0.97, v * 0.93], -1)
    rgba[..., :3] = np.where(inrim[..., None], rim, rgba[..., :3])
    rgba[..., 3] = np.where(inrim, 1.0, rgba[..., 3])

    # 테 바깥 가는 검은 선, 얼굴과 테 사이 어두운 틈
    for ra, rb, c in ((r1, r1 + 1.2, 25), (KR - 0.5, r0, 18)):

        m = (r >= ra) & (r < rb)
        rgba[..., :3] = np.where(m[..., None], c, rgba[..., :3])
        rgba[..., 3] = np.where(m, 1.0, rgba[..., 3])

    big_ = Image.fromarray(np.clip(rgba * [1, 1, 1, 255], 0, 255).astype(np.uint8), 'RGBA')

    # 눈금: 7시 반(MIN) ~ 4시 반(MAX), 9도마다, 45도마다 길고 굵게 (4배로 그려서 줄임)
    dd = ImageDraw.Draw(big_)
    c0 = size * S / 2

    for i in range(31):

        ang = math.radians(135 + i * 9)
        major = i % 5 == 0
        ra, rb = (KR + 11) * S, (KR + (19 if major else 15)) * S
        hw = (1.2 if major else 0.7) * S
        ca, sa = math.cos(ang), math.sin(ang)
        px, py = -sa * hw, ca * hw
        dd.polygon([(c0 + ra * ca + px, c0 + ra * sa + py), (c0 + rb * ca + px, c0 + rb * sa + py), (c0 + rb * ca - px, c0 + rb * sa - py), (c0 + ra * ca - px, c0 + ra * sa - py)], fill=(28, 25, 24, 255))

    im_ = big_.resize((size, size), Image.LANCZOS)

    return im_, (int(cx - size / 2), int(cy - size / 2))


# 테는 바탕에 굽지 않고 따로 저장한다: 최대화로 가로세로 비율이 달라져도 노브처럼 둥글게 보이도록
lay, pos = ring_layer(100, 100)
lay.save(dst.rsplit('/', 1)[0] + '/ring.png' if '/' in dst else 'ring.png')

# 4) 글자 (원래 VOLUME 처럼 검게 찍힌 글씨 + 아래쪽 밝은 테)
d = ImageDraw.Draw(im)
big = ImageFont.truetype('/usr/share/fonts/opentype/inter/Inter-ExtraBold.otf', 17)
small = ImageFont.truetype('/usr/share/fonts/opentype/inter/Inter-ExtraBold.otf', 12)


def label(cx, y, txt, f):

    w = d.textlength(txt, font=f)
    d.text((cx - w / 2, y + 1), txt, font=f, fill=(230, 222, 212, 150))
    d.text((cx - w / 2, y), txt, font=f, fill=(20, 18, 17, 255))


label(C1[0], C1[1] + 83, 'VOLUME', big)
label(C1[0] - 64, C1[1] + 66, 'MIN', small)
label(C1[0] + 64, C1[1] + 66, 'MAX', small)
label(C2[0], C2[1] + 83, 'TUNING', big)
label(C2[0] - 64, C2[1] + 66, 'LOW', small)
label(C2[0] + 64, C2[1] + 66, 'HIGH', small)

im.save(dst, quality=95)
print('knob s', round(148 * K, 1), 'vol xy', C1[0] - 74 * K, C1[1] - 74 * K, 'tune xy', C2[0] - 74 * K, C2[1] - 74 * K)
