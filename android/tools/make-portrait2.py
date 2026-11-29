# 세로 스킨 2 (카세트 덱) 만들기
# 사용자 그림(941 x 1672)에서 휴대폰 상태바를 잘라내고,
# 코드로 움직일 부분(LCD 글자 · 스펙트럼 · 진행바, 다이얼 바늘, 주파수 숫자, VU 바늘)을 지운다.
# 불이 켜진 채 그려진 버튼(MP3 모드, 튜너 FM, BAND FM)은 꺼진 모양으로 바꾼다.
# 노브 · 스피커 · 테이프 릴 · VU 축 · 꺼진 전원 버튼은 따로 잘라 PNG 로 만든다.
#
# 사용: python3 make-portrait2.py 원본.png 결과폴더

import sys
import os
import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

SRC = sys.argv[1]
OUT = sys.argv[2]
os.makedirs(OUT, exist_ok=True)

im = cv2.cvtColor(np.array(Image.open(SRC).convert('RGB')), cv2.COLOR_RGB2BGR)
H0, W0 = im.shape[:2]
ORIG = im.copy()


def inpaint(img, mask, r=5):

    return cv2.inpaint(img, mask, r, cv2.INPAINT_TELEA)


def rect_mask(rects):

    m = np.zeros((H0, W0), np.uint8)

    for (x0, y0, x1, y1) in rects:

        m[y0:y1, x0:x1] = 255

    return m


def row_fill(x0, y0, x1, y1, sx, soft=1.5):

    # 줄마다 sx 열(3칸) 색으로 칠하고, 가장자리만 부드럽게 섞는다
    global im

    fill = im.astype(np.float32).copy()

    for y in range(y0, y1):

        fill[y, x0:x1] = im[y, sx:sx + 3].astype(np.float32).mean(axis=0)

    m = rect_mask([(x0, y0, x1, y1)]).astype(np.float32) / 255
    m = cv2.GaussianBlur(m, (0, 0), soft)[..., None]
    im = (im.astype(np.float32) * (1 - m) + fill * m).clip(0, 255).astype(np.uint8)


def row_lerp(x0, y0, x1, y1, soft=1.5):

    # 줄마다 왼쪽 바깥 색 → 오른쪽 바깥 색으로 이어 칠한다 (바탕의 밝기 변화를 살린다)
    global im

    fill = im.astype(np.float32).copy()
    t = np.linspace(0, 1, x1 - x0)[:, None]

    for y in range(y0, y1):

        a = im[y, x0 - 4:x0 - 1].astype(np.float32).mean(axis=0)
        b = im[y, x1 + 1:x1 + 4].astype(np.float32).mean(axis=0)
        fill[y, x0:x1] = a * (1 - t) + b * t

    m = rect_mask([(x0, y0, x1, y1)]).astype(np.float32) / 255
    m = cv2.GaussianBlur(m, (0, 0), soft)[..., None]
    im = (im.astype(np.float32) * (1 - m) + fill * m).clip(0, 255).astype(np.uint8)


def unwarm(x0, y0, x1, y1, keep=None):

    # 주황 불빛 번짐 지우기: 회색 금속 · 검은 바탕은 R ≈ G ≈ B 이므로 빨강 · 초록을 파랑에 맞춘다
    reg = im[y0:y1, x0:x1].astype(np.float32)
    B, G, R = reg[..., 0], reg[..., 1], reg[..., 2]
    nr = np.minimum(R, B * 1.06 + 6)
    ng = np.minimum(G, B * 1.04 + 5)

    if keep is not None:

        kx0, ky0, kx1, ky1 = keep
        k = np.zeros(R.shape, bool)
        k[max(0, ky0 - y0):max(0, ky1 - y0), max(0, kx0 - x0):max(0, kx1 - x0)] = True
        nr = np.where(k, R, nr)
        ng = np.where(k, G, ng)

    reg[..., 2] = nr
    reg[..., 1] = ng
    im[y0:y1, x0:x1] = reg.clip(0, 255).astype(np.uint8)


def paste(sx0, sy0, sx1, sy1, dx0, dy0, dw=None, soft=2.0):

    # 그림 조각 옮기기 (가장자리 부드럽게). dw 가 있으면 너비를 맞춰 늘인다
    global im

    piece = im[sy0:sy1, sx0:sx1].copy()

    if dw is not None:

        piece = cv2.resize(piece, (dw, sy1 - sy0), interpolation=cv2.INTER_CUBIC)

    h, w = piece.shape[:2]
    m = np.zeros((h, w), np.float32)
    m[3:h - 3, 3:w - 3] = 1
    m = cv2.GaussianBlur(m, (0, 0), soft)[..., None]
    d = im[dy0:dy0 + h, dx0:dx0 + w].astype(np.float32)
    im[dy0:dy0 + h, dx0:dx0 + w] = (d * (1 - m) + piece.astype(np.float32) * m).clip(0, 255).astype(np.uint8)


def glyph(src, sx, sy, w, h, dx, dy, color, lo=90, hi=170):

    # 원본(불 켜진 글자)의 밝은 획 모양만 따서 color 로 칠한다
    g = src[sy:sy + h, sx:sx + w].astype(np.float32)
    lum = g.max(axis=2)
    a = np.clip((lum - lo) / (hi - lo), 0, 1)[..., None]
    d = im[dy:dy + h, dx:dx + w].astype(np.float32)
    c = np.array(color, np.float32)[None, None, :]
    im[dy:dy + h, dx:dx + w] = (d * (1 - a) + c * a).clip(0, 255).astype(np.uint8)


# ---------------------------------------------------------------
# 1. MP3 모드 버튼: RADIO 버튼 몸체를 옮겨 와 꺼진 모양 + 흰 글자
# ---------------------------------------------------------------

paste(396, 306, 568, 382, 31, 306)
im = inpaint(im, rect_mask([(62, 326, 180, 364)]), 4)
glyph(ORIG, 60, 324, 125, 40, 60, 324, (232, 232, 232), 120, 200)
unwarm(10, 290, 215, 400, keep=(34, 310, 198, 378))

# ---------------------------------------------------------------
# 2. 튜너 FM · AM (왼쪽) 지우기, BAND FM: AM 버튼을 옮겨 와 꺼진 모양 + FM 글자
# ---------------------------------------------------------------

# 튜너 글자 아래 FM · AM 버튼은 지운다 (BAND 의 FM · AM 만 쓴다)
# '안테나 TUNER' 글자는 칸 가운데로 내린다
unwarm(36, 1064, 196, 1124)
tuner = im[1038:1080, 48:182].copy()
row_lerp(42, 1038, 184, 1164)
ta = np.clip((tuner.max(axis=2, keepdims=True).astype(np.float32) - 80) / 100, 0, 1)
dst = im[1080:1122, 48:182].astype(np.float32)
im[1080:1122, 48:182] = (dst * (1 - ta) + tuner.astype(np.float32) * ta).clip(0, 255).astype(np.uint8)

paste(752, 1221, 854, 1279, 647, 1221, dw=106)
im = inpaint(im, rect_mask([(680, 1234, 722, 1265)]), 4)
glyph(ORIG, 676, 1239, 50, 22, 676, 1239, (32, 32, 32), 140, 220)
unwarm(636, 1212, 760, 1300, keep=(650, 1223, 750, 1276))

# ---------------------------------------------------------------
# 3. 다이얼 바늘 (빨간 선과 번짐) 지우기 → 눈금 · 숫자 다시 만들기
# ---------------------------------------------------------------

x0, x1, y0, y1 = 515, 582, 1040, 1168
reg = im[y0:y1, x0:x1].astype(np.float32)
B, G, R = reg[..., 0], reg[..., 1], reg[..., 2]
reg[..., 2] = np.minimum(R, np.maximum(G, B) * 1.8 + 8)
im[y0:y1, x0:x1] = reg.clip(0, 255).astype(np.uint8)

# 가운데 굵은 선 자리: 같은 무늬의 세로 띠를 왼쪽에서 옮겨 온다
#   FM 숫자 줄은 2MHz(53px) 왼쪽, 눈금 · AM 줄은 3MHz(80px) 왼쪽 (숫자가 없는 자리)
FM_STEP = 26.675
bx0, bx1 = 535, 556

for (by0, by1, sh) in ((1046, 1086, int(round(FM_STEP * 2))), (1086, 1162, int(round(FM_STEP * 3)))):

    im[by0:by1, bx0:bx1] = im[by0:by1, bx0 - sh:bx1 - sh]

# 띠의 밝기를 줄마다 양옆에 맞춘다
by0, by1 = 1046, 1162
col = im[by0:by1, bx0:bx1].astype(np.float32)
lft = im[by0:by1, bx0 - 5:bx0 - 1].astype(np.float32).mean(axis=1)
rgt = im[by0:by1, bx1 + 1:bx1 + 5].astype(np.float32).mean(axis=1)
gl = np.clip((lft + 4) / (col[:, 0:3].mean(axis=1) + 4), 0.6, 1.8)
gr = np.clip((rgt + 4) / (col[:, -3:].mean(axis=1) + 4), 0.6, 1.8)
t = np.linspace(0, 1, col.shape[1])[None, :, None]
gain = gl[:, None, :] * (1 - t) + gr[:, None, :] * t
im[by0:by1, bx0:bx1] = (col * gain).clip(0, 255).astype(np.uint8)

# 바늘 빛을 빼면서 푸르스름해진 눈금은 다른 눈금처럼 따뜻한 흰색으로
reg = im[1080:1124, 515:582].astype(np.float32)
B, G, R = reg[..., 0], reg[..., 1], reg[..., 2]
cool = (np.maximum(B, G) > R - 4) & (reg.max(axis=2) > 120)
v = reg.max(axis=2)
reg[cool] = np.stack([v * 0.86, v * 0.92, v], axis=-1)[cool]
im[1080:1124, 515:582] = reg.clip(0, 255).astype(np.uint8)

# AM 900 의 '9' 는 바늘에 가려 있었으므로 FM 98 의 '9' 를 옮겨 붙인다
glyph(ORIG, 560, 1058, 11, 25, 545, 1124, (235, 235, 235), 110, 190)

# ---------------------------------------------------------------
# 4. LCD: 스펙트럼 · 곡 제목 · Artist/Album · 시간 · 진행바 지우기
# ---------------------------------------------------------------

row_lerp(34, 441, 368, 567)
row_lerp(390, 446, 716, 542)
row_lerp(32, 564, 678, 606)

# ---------------------------------------------------------------
# 5. 주파수 표시창 글자 지우기
# ---------------------------------------------------------------

row_fill(378, 1201, 600, 1240, 373)

# ---------------------------------------------------------------
# 6. VU 바늘 지우기 (L, R: R 은 L 에서 (1, 165) 아래)
# ---------------------------------------------------------------

m = np.zeros((H0, W0), np.uint8)

for (dx, dy) in ((0, 0), (1, 165)):

    cv2.line(m, (677 + dx, 720 + dy), (752 + dx, 792 + dy), 255, 12)

im = cv2.inpaint(im, m, 9, cv2.INPAINT_TELEA)

# ---------------------------------------------------------------
# 7. 잘라낸 부품
# ---------------------------------------------------------------

rgb = Image.fromarray(cv2.cvtColor(im, cv2.COLOR_BGR2RGB)).convert('RGBA')


def disc(cx, cy, r, rot=0, soft=1.5):

    c = rgb.crop((cx - r, cy - r, cx + r, cy + r))
    mask = Image.new('L', c.size, 0)
    ImageDraw.Draw(mask).ellipse((1, 1, 2 * r - 2, 2 * r - 2), fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(soft))
    c.putalpha(mask)

    if rot:

        c = c.rotate(rot, resample=Image.BICUBIC)

    return c


# 노브: 볼륨은 주황 표시가 오른쪽(3시)을 보게 돌려 둔다
disc(260, 1245, 52).save(os.path.join(OUT, 'knobT.png'))
disc(470, 1480, 100, rot=-26).save(os.path.join(OUT, 'knobV.png'))

# 스피커 안쪽
disc(162, 1490, 128).save(os.path.join(OUT, 'coneL.png'))
disc(778, 1490, 128).save(os.path.join(OUT, 'coneR.png'))

# 테이프 릴
disc(217, 818, 43).save(os.path.join(OUT, 'reelL.png'))
disc(418, 818, 43).save(os.path.join(OUT, 'reelR.png'))

# VU 축
rgb.crop((730, 779, 810, 798)).save(os.path.join(OUT, 'hubL.png'))
rgb.crop((731, 944, 811, 963)).save(os.path.join(OUT, 'hubR.png'))

# 꺼진 전원 버튼 (주황 불빛을 회색으로)
pw = rgb.crop((26, 182, 142, 286)).convert('RGB')
a = np.asarray(pw).astype(np.float32)
lum = a.mean(axis=2, keepdims=True)
sat = (a.max(axis=2, keepdims=True) - a.min(axis=2, keepdims=True)) / 255
k = np.clip(sat * 2.5, 0, 1)
off = a * (1 - k) + (lum * 0.38 + 14) * k
Image.fromarray(off.clip(0, 255).astype(np.uint8)).save(os.path.join(OUT, 'powerOff.png'))

# ---------------------------------------------------------------
# 8. 휴대폰 상태바 잘라내기 (둥근 모서리 몸체만)
# ---------------------------------------------------------------

CROP = (0, 56, 941, 1668)
body = rgb.crop(CROP)

# ---------------------------------------------------------------
# 9. 표시창과 카세트 사이에 유튜브 줄(128 줄)을 끼운다 (스킨 1 처럼 늘 보이게)
#    휴대폰 세로 화면은 그림보다 길어서 높이를 늘려도 넉넉하다
# ---------------------------------------------------------------

YT_Y, YT_H = 578, 128
B = np.array(body.convert('RGB'))
metal = B[572:584]
band = np.concatenate([metal] * (YT_H // len(metal) + 1), axis=0)[:YT_H].copy()
bp = Image.fromarray(band)
d = ImageDraw.Draw(bp)

# 판: 밝은 금속 테두리 → 어두운 테두리 → 검은 바탕
d.rounded_rectangle((18, 5, 922, 122), radius=16, fill=(205, 207, 210))
d.rounded_rectangle((21, 8, 919, 119), radius=14, fill=(58, 58, 60))
d.rounded_rectangle((25, 12, 915, 115), radius=11, fill=(14, 14, 15))

# 유튜브 로고 (빨간 둥근 네모 + 흰 세모 + YouTube 글자)
d.rounded_rectangle((42, 29, 90, 63), radius=9, fill=(235, 25, 25))
d.polygon([(60, 37), (60, 55), (75, 46)], fill=(255, 255, 255))
f = ImageFont.truetype('/usr/share/fonts/opentype/inter/Inter-Bold.otf', 27)
d.text((96, 46), 'YouTube', font=f, fill=(245, 245, 245), anchor='lm')

B = np.concatenate([B[:YT_Y], np.asarray(bp), B[YT_Y:]], axis=0)
body = Image.fromarray(B).convert('RGBA')
mask = Image.new('L', body.size, 0)
ImageDraw.Draw(mask).rounded_rectangle((0, 0, body.size[0] - 1, body.size[1] - 1), radius=40, fill=255)
body.putalpha(mask)
body.save(os.path.join(OUT, 'skin.png'))
body.save(os.path.join(OUT, 'skin.webp'), quality=92, method=6)

print('crop', CROP, 'size', body.size)
