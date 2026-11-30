# 스킨2: 작은 튜닝 노브 자리(그림자 우물) + TUNING 글자를 바탕 그림에 그린다
import sys
from PIL import Image, ImageDraw, ImageFilter, ImageFont

src, dst = sys.argv[1], sys.argv[2]
im = Image.open(src).convert('RGBA')
cx, cy, r = 1488, 389, 25

# 노브 밑 그림자 (오른쪽 아래로 살짝)
sh = Image.new('L', im.size, 0)
ImageDraw.Draw(sh).ellipse((cx - r - 1, cy - r + 1, cx + r + 4, cy + r + 5), fill=150)
sh = sh.filter(ImageFilter.GaussianBlur(4))
dark = Image.new('RGBA', im.size, (20, 16, 14, 255))
im = Image.composite(dark, im, sh)

d = ImageDraw.Draw(im)

# TUNING 글자 (VOLUME 과 같은 찍힌 글씨)
f = ImageFont.truetype('/usr/share/fonts/opentype/inter/Inter-ExtraBold.otf', 13)
txt = 'TUNING'
w = d.textlength(txt, font=f)
tx, ty = 1452 - w, 382
d.text((tx, ty + 1), txt, font=f, fill=(225, 215, 205, 160))
d.text((tx, ty), txt, font=f, fill=(22, 19, 18, 255))

im.save(dst, quality=95)
