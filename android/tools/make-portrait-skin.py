# 세로 스킨 시안: 스킨 2 사진 조각을 세로로 다시 배치
from PIL import Image, ImageDraw, ImageFilter
import sys

S = Image.open(sys.argv[1]).convert('RGBA')
OUT = sys.argv[2]

def crop(x0, y0, x1, y1):
    return S.crop((x0, y0, x1, y1))

def feather(img, r=10):
    w, h = img.size
    m = Image.new('L', (w, h), 0)
    d = ImageDraw.Draw(m)
    d.rectangle((r, r, w - r - 1, h - r - 1), fill=255)
    m = m.filter(ImageFilter.GaussianBlur(r / 2))
    a = img.getchannel('A')
    from PIL import ImageChops
    img = img.copy()
    img.putalpha(ImageChops.multiply(a, m))
    return img

def circle(img, cx, cy, r, soft=3):
    w, h = img.size
    m = Image.new('L', (w, h), 0)
    ImageDraw.Draw(m).ellipse((cx - r, cy - r, cx + r, cy + r), fill=255)
    m = m.filter(ImageFilter.GaussianBlur(soft))
    img = img.copy()
    img.putalpha(m)
    return img

def hstretch(img, x0, x1, width):
    # 가운데 [x0,x1) 부분만 늘려 전체 너비를 width 로
    w, h = img.size
    L = img.crop((0, 0, x0, h))
    M = img.crop((x0, 0, x1, h)).resize((width - x0 - (w - x1), h), Image.LANCZOS)
    R = img.crop((x1, 0, w, h))
    out = Image.new('RGBA', (width, h))
    out.paste(L, (0, 0)); out.paste(M, (x0, 0)); out.paste(R, (width - (w - x1), 0))
    return out

def vstretch(img, y0, y1, height):
    return hstretch(img.transpose(Image.TRANSPOSE), y0, y1, height).transpose(Image.TRANSPOSE)

W = 240 + 930 + 67
H = 2600
E = 42                      # 몸체 옆 테두리 두께
P = {}                      # 부품 위치 기록 (좌표표 만들 때 씀)

can = Image.new('RGBA', (W, H), (0, 0, 0, 0))

# 1. 몸체 판 (붓 자국 금속): 판 조각을 가로로 늘리고 세로로 거울 반복
patch = crop(55, 150, 262, 360)
patch = patch.resize((W - 2 * E, patch.size[1]), Image.LANCZOS)
ph = patch.size[1]
flip = patch.transpose(Image.FLIP_TOP_BOTTOM)
y = 100
k = 0
while y < H - 90:
    can.paste(patch if k % 2 == 0 else flip, (E, y))
    y += ph
    k += 1

# 2. 옆 테두리
le = crop(0, 520, E, 700)
re = crop(1562 - E, 520, 1562, 700)
can.paste(le.resize((E, H - 100 - 95)), (0, 100))
can.paste(re.resize((E, H - 100 - 95)), (W - E, 100))

# 3. 아래 테두리 (모서리 + 가운데 늘림)
rim = crop(0, 905, 1562, 1007)
rim = hstretch(rim, 300, 1260, W)
can.alpha_composite(rim, (0, H - rim.size[1]))

# 4. 위 막대: 전원 + 키 9개 + 오른쪽 끝
top = Image.new('RGBA', (W, 118))
top.paste(crop(0, 0, 240, 118), (0, 0))
top.paste(crop(240, 0, 1170, 118), (240, 0))
top.paste(crop(1495, 0, 1562, 118), (1170, 0))
can.alpha_composite(top, (0, 0))
P['keysDx'] = 0

# 5. LCD
lcd = feather(crop(268, 118, 1292, 362), 8)
lx, ly = (W - lcd.size[0]) // 2, 118
can.alpha_composite(lcd, (lx, ly))
P['lcd'] = (lx - 268, ly - 118)

# 6. 볼륨 노브 자리 (눈금 · MIN/MAX/VOLUME)
vol = feather(crop(1278, 112, 1530, 365), 10)
vx, vy = W - E - 10 - vol.size[0], 372
can.alpha_composite(vol, (vx, vy))
P['vol'] = (vx - 1278, vy - 112)

# 7. 유튜브 막대 → 두 줄 (로고 + 링크 칸 / 버튼들)
ybar = crop(262, 360, 1380, 424)
row1 = Image.new('RGBA', (W - 2 * E - 20, ybar.size[1]))
left = ybar.crop((0, 0, 695, ybar.size[1]))            # 로고 + 링크 칸 + x
left = hstretch(left, 218, 598, row1.size[0] - 14)
row1.paste(left, (0, 0))
row1.paste(ybar.crop((0, 0, 14, ybar.size[1])).transpose(Image.FLIP_LEFT_RIGHT), (row1.size[0] - 14, 0))
y1 = 640
can.alpha_composite(feather(row1, 4), (E + 10, y1))
P['ytRow1'] = (E + 10, y1, row1.size[0])

row2src = ybar.crop((950 - 262, 0, ybar.size[0], ybar.size[1]))   # 링크 재생 · 음원 추출 · 설정
r2 = Image.new('RGBA', (row2src.size[0] + 28, row2src.size[1]))
r2.paste(ybar.crop((0, 0, 14, ybar.size[1])), (0, 0))
r2.paste(row2src, (14, 0))
x2 = (W - r2.size[0]) // 2
y2 = 714
can.alpha_composite(feather(r2, 4), (x2, y2))
P['ytRow2'] = (x2 + 14 - 950, y2 - 360)

# 8. 앨범 사진 + VU 두 개
art = feather(crop(392, 436, 664, 716), 8)
ax, ay = E + 18, 800
can.alpha_composite(art, (ax, ay))
P['art'] = (ax - 392, ay - 436)

vu = feather(crop(396, 720, 1172, 898), 8)
vux = ax + art.size[0] + ((W - E - (ax + art.size[0])) - vu.size[0]) // 2
vuy = ay + (art.size[1] - vu.size[1]) // 2
can.alpha_composite(vu, (vux, vuy))
P['vu'] = (vux - 396, vuy - 720)

# 9. 큰 재생목록 (원래 칸을 9조각으로 늘림)
pl = crop(688, 438, 1168, 712)
pw = W - 2 * E - 30
plh = 1000
pl = hstretch(pl, 120, 270, pw)
pl = vstretch(pl, 70, 240, plh)
px, py = E + 15, 1100
can.alpha_composite(feather(pl, 5), (px, py))
P['pl'] = (px, py, pw, plh)

# 10. 스피커 두 개 + 배지 + 헤드폰 단자
spL = circle(crop(30, 430, 405, 805), 187, 187, 184)
spR = circle(crop(1150, 425, 1525, 800), 189, 189, 184)
sy = py + plh + 25
gap = (W - 2 * 375) // 3
can.alpha_composite(spL, (gap, sy))
can.alpha_composite(spR, (2 * gap + 375, sy))
P['spL'] = (gap - 30, sy - 430)
P['spR'] = (2 * gap + 375 - 1150, sy - 425)

badge = feather(crop(52, 832, 292, 912), 6)
by = sy + 375 + 10
can.alpha_composite(badge, (E + 20, by))
P['badge'] = (E + 20 - 52, by - 832)

jack = feather(crop(1352, 820, 1500, 892), 6)
can.alpha_composite(jack, (W - E - 20 - jack.size[0], by + 4))
P['jack'] = (W - E - 20 - jack.size[0] - 1352, by + 4 - 820)

import json
json.dump(P, open('offsets.json','w'))
print('H used', by + badge.size[1], 'of', H)
print(P)
can.save(OUT)
