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

# 3) 노브 둘레(눈금 · 테두리)를 줄여서 두 자리에 붙인다
ring = orig.crop((OC[0] - R, OC[1] - R, OC[0] + R, OC[1] + R))
n = int(2 * R * K)
ring = ring.resize((n, n), Image.LANCZOS)
rm = Image.new('L', (n, n), 0)
ImageDraw.Draw(rm).ellipse((5, 5, n - 6, n - 6), fill=255)
rm = rm.filter(ImageFilter.GaussianBlur(4))

for c in (C1, C2):

    im.paste(ring, (c[0] - n // 2, c[1] - n // 2), rm)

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
