# 세로 스킨 1 (라디오 다이얼) 만들기
# 사용자 그림(942 x 1670)에서 휴대폰 테두리를 잘라내고,
# 코드로 움직일 부분(다이얼 바늘, LCD 글자 · 스펙트럼, 재생목록 줄, VU 바늘, 링크 글자)을 지운다.
# 노브 · 스피커 · VU 축은 따로 잘라 PNG 로 만든다.
#
# 사용: python3 make-portrait1.py 원본.png 결과폴더

import sys
import os
import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

SRC = sys.argv[1]
OUT = sys.argv[2]
os.makedirs(OUT, exist_ok=True)

BOLD = '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf'
REG = '/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf'

im = cv2.cvtColor(np.array(Image.open(SRC).convert('RGB')), cv2.COLOR_RGB2BGR)
H0, W0 = im.shape[:2]


def inpaint(img, mask, r=5):

    return cv2.inpaint(img, mask, r, cv2.INPAINT_TELEA)


def rect_mask(rects):

    m = np.zeros((H0, W0), np.uint8)

    for (x0, y0, x1, y1) in rects:

        m[y0:y1, x0:x1] = 255

    return m


def text(img, s, cx, cy, size, color, font=BOLD):

    p = Image.fromarray(cv2.cvtColor(img, cv2.COLOR_BGR2RGB))
    d = ImageDraw.Draw(p)
    f = ImageFont.truetype(font, size)
    d.text((cx, cy), s, font=f, fill=color, anchor='mm')

    return cv2.cvtColor(np.array(p), cv2.COLOR_RGB2BGR)


# ---------------------------------------------------------------
# 1. 다이얼 바늘 (빨간 선과 번짐) 지우기 → 눈금 · 숫자 다시 그리기
# ---------------------------------------------------------------

# 바늘 빛은 빨간색만 더해진 것이라, 초록 · 파랑 밝기로 본래 빨강을 되살린다
x0, x1, y0, y1 = 590, 720, 250, 394
reg = im[y0:y1, x0:x1].astype(np.float32)
B, G, R = reg[..., 0], reg[..., 1], reg[..., 2]
reg[..., 2] = np.minimum(R, np.maximum(G, B) * 1.8 + 8)
im[y0:y1, x0:x1] = reg.clip(0, 255).astype(np.uint8)

# 가운데 굵은 선 자리: 같은 무늬인 4MHz 왼쪽 세로 띠를 옮겨 오고,
# 숫자 98 · 900 은 다른 숫자 글자를 한 자씩 옮겨 붙여 만든다
im[264:381, 643:664] = im[264:381, 643 - 76:664 - 76]

# 옮겨 온 띠의 밝기를 줄마다 양옆에 맞춘다 (가운데로 갈수록 빛이 세므로)
col = im[264:381, 643:664].astype(np.float32)
lft = im[264:381, 638:642].astype(np.float32).mean(axis=1)
rgt = im[264:381, 665:669].astype(np.float32).mean(axis=1)
gl = np.clip((lft + 4) / (col[:, 0:3].mean(axis=1) + 4), 0.6, 1.8)
gr = np.clip((rgt + 4) / (col[:, -3:].mean(axis=1) + 4), 0.6, 1.8)
t = np.linspace(0, 1, col.shape[1])[None, :, None]
gain = gl[:, None, :] * (1 - t) + gr[:, None, :] * t
im[264:381, 643:664] = (col * gain).clip(0, 255).astype(np.uint8)
im = inpaint(im, rect_mask([(643, 250, 664, 265), (643, 380, 664, 395)]), 5)


def glyph(sx, sy, w, h, dx, dy, tint=None):

    # 글자 획(밝은 부분)만 옮겨 붙인다
    g = im[sy:sy + h, sx:sx + w].astype(np.float32)
    lum = g.max(axis=2, keepdims=True)
    a = np.clip((lum - 70) / 110, 0, 1)

    if tint is not None:

        g = g * np.array(tint, np.float32)

    d = im[dy:dy + h, dx:dx + w].astype(np.float32)
    im[dy:dy + h, dx:dx + w] = (d * (1 - a) + g * a).clip(0, 255).astype(np.uint8)


# 옮겨 온 띠에 섞인 다른 숫자를 먼저 지운다
im = inpaint(im, rect_mask([(642, 281, 665, 305), (633, 341, 667, 364)]), 5)

# FM 98 = '9'(96 의 9) + '8'(88 의 뒤 8)
glyph(607, 283, 9, 20, 644, 283)
glyph(461, 283, 9, 20, 653, 283)

# AM 900 = '9'(FM 9 를 노란 흰색으로) + '0' '0'(800 의 0 0)
glyph(607, 285, 9, 17, 636, 344, (0.78, 0.92, 1.0))
glyph(601, 343, 19, 19, 645, 343)

# ---------------------------------------------------------------
# 2. LCD: 스펙트럼 · 곡 제목 · Artist/Album · 시간 · 진행바 지우기
# ---------------------------------------------------------------

# 번지지 않게: 줄마다 오른쪽 바깥 색으로 칠하고 가장자리만 부드럽게
fill = im.astype(np.float32).copy()
R3 = [(245, 428, 458, 528, 765), (458, 441, 762, 528, 765), (250, 533, 706, 566, 709)]

for (x0, y0, x1, y1, sx) in R3:

    for y in range(y0, y1):

        fill[y, x0:x1] = im[y, sx:sx + 3].astype(np.float32).mean(axis=0)

m = rect_mask([r[:4] for r in R3]).astype(np.float32) / 255
m = cv2.GaussianBlur(m, (0, 0), 2.0)[..., None]
im = (im.astype(np.float32) * (1 - m) + fill * m).clip(0, 255).astype(np.uint8)

# ---------------------------------------------------------------
# 3. 유튜브 링크 칸 글자 지우기
# ---------------------------------------------------------------

im = inpaint(im, rect_mask([(338, 602, 712, 630)]), 5)

# ---------------------------------------------------------------
# 4. 재생목록: 곡 수 · 줄들 지우기 (어두운 바탕으로)
# ---------------------------------------------------------------

im = inpaint(im, rect_mask([(520, 716, 590, 744)]), 5)
rows = (410, 750, 888, 904)
bg = np.array([22, 20, 19], np.uint8)            # BGR
im[rows[1]:rows[3], rows[0]:rows[2]] = bg

# ---------------------------------------------------------------
# 5. VU 바늘 지우기 (L, R)
# ---------------------------------------------------------------

DX = 429                                     # R 미터는 L 에서 오른쪽으로 429
m = np.zeros((H0, W0), np.uint8)

for dx in (0, DX):

    cv2.line(m, (139 + dx, 977), (220 + dx, 1040), 255, 9)          # 바늘
    cv2.line(m, (137 + dx, 983), (216 + dx, 1044), 255, 7)          # 바늘 그림자

im = cv2.inpaint(im, m, 7, cv2.INPAINT_NS)

# ---------------------------------------------------------------
# 6. FM 버튼: 불 켜진 그림을 AM 버튼 모양으로 바꾸고 FM 글자
# ---------------------------------------------------------------

im[293:336, 248:382] = im[335:378, 248:382].copy()
im = inpaint(im, rect_mask([(292, 302, 337, 323)]), 4)
im = text(im, 'FM', 314, 313, 22, (25, 25, 25), BOLD)

# ---------------------------------------------------------------
# 7. 잘라낸 부품 (노브, 스피커 안쪽, VU 축)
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


# 노브: 주황 표시가 오른쪽(3시)을 보게 돌려 둔다 (원래 약 2시 방향)
disc(299, 1210, 79, rot=-21).save(os.path.join(OUT, 'knobT.png'))
disc(650, 1210, 79, rot=-21).save(os.path.join(OUT, 'knobV.png'))

# 스피커 안쪽 (소리에 맞춰 들썩임)
disc(200, 1470, 112).save(os.path.join(OUT, 'coneL.png'))
disc(742, 1470, 112).save(os.path.join(OUT, 'coneR.png'))

# VU 축 (바늘 아래쪽을 덮는 검은 반원)
rgb.crop((212, 1024, 304, 1050)).save(os.path.join(OUT, 'hubL.png'))
rgb.crop((212 + DX, 1024, 304 + DX, 1050)).save(os.path.join(OUT, 'hubR.png'))

# ---------------------------------------------------------------
# 8. 휴대폰 테두리 · 상태바 잘라내기 (둥근 모서리 몸체만)
# ---------------------------------------------------------------

CROP = (22, 72, 920, 1652)
body = rgb.crop(CROP)
mask = Image.new('L', body.size, 0)
ImageDraw.Draw(mask).rounded_rectangle((0, 0, body.size[0] - 1, body.size[1] - 1), radius=46, fill=255)

# ---------------------------------------------------------------
# 9. 자리 다시 나누기 (아래 좌표는 모두 잘라낸 몸체 기준)
#    노브 칸을 줄이고, 유튜브 칸(+30)과 앨범 · 재생목록 칸(+130)을 키운다 (전체 높이 1660).
#    왼쪽 모드 버튼은 4개(내 음악, YouTube 재생, 라디오, 폴더)로 크게 다시 그린다.
# ---------------------------------------------------------------

A = np.array(body.convert('RGB')).astype(np.float32)
ORG = A.copy()


def lerp_fill(a, x0, y0, x1, y1, lx, rx):

    # 줄마다 lx 열 색 → rx 열 색으로 이어 칠한다 (가로 결 금속판에 맞음)
    t = np.linspace(0, 1, x1 - x0)[:, None]

    for y in range(y0, y1):

        c0 = a[y, lx:lx + 3].mean(axis=0)
        c1 = a[y, rx:rx + 3].mean(axis=0)
        a[y, x0:x1] = c0 * (1 - t) + c1 * t


def put(a, piece, x, y, soft=2.0):

    # 조각을 가장자리 부드럽게 붙인다
    h, w = piece.shape[:2]
    m = np.zeros((h, w), np.float32)
    m[2:h - 2, 2:w - 2] = 1
    m = cv2.GaussianBlur(m, (0, 0), soft)[..., None]
    a[y:y + h, x:x + w] = a[y:y + h, x:x + w] * (1 - m) + piece * m


def stretch_rows(a, y0, y1, extra):

    # y0~y1 줄을 extra 만큼 늘린다 (아래는 그만큼 밀려 내려가고, 맨 아래 extra 줄은 버린다)
    mid = cv2.resize(a[y0:y1], (a.shape[1], y1 - y0 + extra), interpolation=cv2.INTER_LINEAR)

    return np.concatenate([a[:y0], mid, a[y1:a.shape[0] - extra]], axis=0)


# 9-1. 노브 칸 (1005~1242) 을 157 줄로 줄인다: 노브는 0.64 배로 줄여 다시 붙인다
KS = 0.64
KY0, KY1, KH = 1005, 1242, 157
knobL = A[1015:1232, 158:420].copy()
knobR = A[1015:1232, 505:765].copy()
screw = A[1017:1047, 36:66].copy()

lerp_fill(A, 150, 1012, 433, 1236, 146, 434)
lerp_fill(A, 466, 1012, 802, 1236, 462, 803)

for (sx, sy) in ((36, 1017), (834, 1017), (36, 1198), (834, 1198)):

    lerp_fill(A, sx, sy, sx + 31, sy + 31, sx - 4, sx + 32)

band = cv2.resize(A[KY0:KY1], (A.shape[1], KH), interpolation=cv2.INTER_AREA)
# 스킨 2 와 같은 비율(941 x 1740)이 되게 전체 높이를 1660 으로 (늘어나는 줄은 아래 stretch_rows 가 채운다)
NEW_H = 1660
A = np.concatenate([A[:KY0], band, A[KY1:], np.zeros((KY1 - KY0 - KH + NEW_H - 1580, A.shape[1], 3), np.float32)], axis=0)


def ky(y):

    return KY0 + (y - KY0) * KH / (KY1 - KY0)


for (piece, cx, cy) in ((knobL, 289, 1123.5), (knobR, 635, 1123.5)):

    h, w = piece.shape[:2]
    sm = cv2.resize(piece, (int(w * KS), int(h * KS)), interpolation=cv2.INTER_AREA)
    put(A, sm, int(cx - sm.shape[1] / 2), int(ky(cy) - sm.shape[0] / 2))

for (sx, sy) in ((36, 1017), (834, 1017), (36, 1198), (834, 1198)):

    put(A, screw, sx, int(ky(sy + 15) - 15), 1.0)

# 9-2. 앨범 · 재생목록 칸: 760~800 줄을 50 줄 늘리고, 앨범 사진은 비율을 지켜 다시 붙인다
photo = ORG[644:833, 40:356].copy()
ART_PLUS = 130
A = stretch_rows(A, 760, 800, ART_PLUS)
ph = 833 - 644 + ART_PLUS
pw = int(photo.shape[1] * ph / photo.shape[0])
big = cv2.resize(photo, (pw, ph), interpolation=cv2.INTER_CUBIC)
cut = (pw - photo.shape[1]) // 2
put(A, big[:, cut:cut + photo.shape[1]], 40, 644, 1.2)

# 9-3. 유튜브 칸: 링크 칸 · 버튼 · 톱니를 지우고(코드로 다시 그림) 600 줄에서 30 줄 늘린다
for y in range(514, 624):

    c = A[y, 38:41].mean(axis=0)
    x0 = 228 if y < 568 else 32
    A[y, x0:868] = c

A = stretch_rows(A, 590, 600, 30)

# 재생목록 머리의 ≡(크게 보기) 버튼 그림 지우기 (왼쪽 PLAYLIST 버튼으로 대신)
lerp_fill(A, 815, 663, 873, 707, 811, 874)

# 9-4. 왼쪽 모드 버튼: 6개 → 5개 (음원추출 빼고 높이 50, 글자는 영어)
tpl = ORG[406:444, 18:192].copy()                   # '폴더' 버튼 몸체
tpl_u8 = tpl.clip(0, 255).astype(np.uint8)
m = np.zeros(tpl_u8.shape[:2], np.uint8)
m[6:32, 8:168] = 255
tpl = cv2.inpaint(tpl_u8, m, 5, cv2.INPAINT_TELEA).astype(np.float32)


def tall_button(h):

    # 위 · 아래 12 줄은 그대로, 가운데만 늘린다 (둥근 모서리가 찌그러지지 않게)
    top, bot = tpl[:12], tpl[-12:]
    mid = cv2.resize(tpl[12:-12], (tpl.shape[1], h - 24), interpolation=cv2.INTER_LINEAR)

    return np.concatenate([top, mid, bot], axis=0)


# 버튼 사이 금속 바탕: 버튼 사이 틈 줄을 되풀이해 깐다
gap = ORG[446:453, 12:198].copy()

for y in range(212, 499):

    A[y, 12:198] = gap[(y - 212) % gap.shape[0]]

# 5개 버튼 (스킨 2 처럼 영어): 아이콘은 원래 버튼에서, 글자는 새로 쓴다
MODE_H = 50
MODE_Y = [216 + i * (MODE_H + 7) for i in range(5)]
MODE_SRC = [216, 261, 356, 406, 454]                 # 내 음악, YouTube 재생, 라디오, 폴더, 재생목록 (원래 자리)
MODE_TXT = ['MP3', 'YOUTUBE', 'RADIO', 'FOLDER', 'PLAYLIST']
FONT = '/usr/share/fonts/opentype/inter/Inter-SemiBold.otf'


def label(img, text, x, cy, size):

    # 글자를 조금 좁게 (스킨 2 의 글자 느낌) 써서 흰색으로 얹는다
    f = ImageFont.truetype(FONT, size)
    l, t, r, bt = f.getbbox(text)
    tw, th = r - l + 4, bt - t + 4
    m = Image.new('L', (tw, th), 0)
    ImageDraw.Draw(m).text((2 - l, 2 - t), text, font=f, fill=255)
    m = m.resize((int(tw * 0.86), th), Image.LANCZOS)
    a = (np.asarray(m).astype(np.float32) / 255)[..., None]
    y = int(cy - th / 2)
    h, w = a.shape[:2]
    img[y:y + h, x:x + w] = img[y:y + h, x:x + w] * (1 - a) + np.array([240, 240, 240], np.float32) * a


for (ny, sy, txt) in zip(MODE_Y, MODE_SRC, MODE_TXT):

    A[ny:ny + MODE_H, 18:192] = tall_button(MODE_H)

    # 아이콘 (밝은 부분만) 옮겨 붙이기
    g = ORG[sy + 3:sy + 35, 22:68]
    a = np.clip((g.max(axis=2, keepdims=True) - 70) / 90, 0, 1)
    dy = ny + (MODE_H - g.shape[0]) // 2
    A[dy:dy + g.shape[0], 22:68] = A[dy:dy + g.shape[0], 22:68] * (1 - a) + g * a
    label(A, txt, 74, ny + MODE_H / 2, 21)

body = Image.fromarray(A.clip(0, 255).astype(np.uint8)).convert('RGBA')
mask = Image.new('L', body.size, 0)
ImageDraw.Draw(mask).rounded_rectangle((0, 0, body.size[0] - 1, body.size[1] - 1), radius=46, fill=255)
body.putalpha(mask)
body.save(os.path.join(OUT, 'skin.png'))
body.save(os.path.join(OUT, 'skin.webp'), quality=92, method=6)

print('crop', CROP, 'size', body.size)
