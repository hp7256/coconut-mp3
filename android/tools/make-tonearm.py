# 턴테이블 그림에서 톤암(바늘 팔)을 떼어 낸다 (쓰는 법: python3 android/tools/make-tonearm.py 365)
#   다 만든 뒤 turntable0.png 는 webp 로, arm_full.png 는 그림이 있는 만큼 잘라 arm.webp 로 바꿔 skins/p1 에 둔다
#   arm.png        : 팔만 (투명 바탕)
#   turntable0.png : 팔을 지운 바탕
import math
import numpy as np
import cv2
from PIL import Image, ImageDraw, ImageFilter

SRC = 'android/web/skins/p1/turntable.webp'      # 원본 턴테이블 그림
OUT = '/tmp/tonearm/'                            # 만든 그림을 둘 곳 (미리 만들어 둔다)

t = Image.open(SRC).convert('RGB')
W, H = t.size

m = Image.new('L', t.size, 0)
d = ImageDraw.Draw(m)
line = [(846, 146), (830, 175), (808, 215), (785, 262), (764, 302), (740, 336), (712, 356), (685, 372)]
d.line(line, fill=255, width=26, joint='curve')

for p in line:

    d.ellipse([p[0] - 13, p[1] - 13, p[0] + 13, p[1] + 13], fill=255)

d.polygon([(534, 430), (648, 370), (697, 372), (706, 398), (614, 464), (592, 502), (558, 502), (533, 472)], fill=255)

armMask = m.filter(ImageFilter.GaussianBlur(1.2))
hole = np.array(m.filter(ImageFilter.MaxFilter(13))) > 0

# 팔 그림
arm = t.copy().convert('RGBA')
arm.putalpha(armMask)
arm.save(OUT + 'arm_full.png')

# 판 위: 같은 반지름에서 팔이 없는 가장 가까운 각도의 점을 가져온다 (빛 반사가 비슷하게)
a = np.array(t).astype(np.float32)
YY, XX = np.mgrid[0:H, 0:W]
ys, xs = np.nonzero(hole)
out = a.copy()
done = np.zeros(len(xs), bool)


def fill(cx, cy, k, r0, r1, badExtra):

    u = xs - cx
    v = (ys - cy) * k
    r = np.sqrt(u * u + v * v)
    th = np.arctan2(v, u)
    todo = (r >= r0) & (r < r1) & ~done
    bad = hole | badExtra
    acc = np.zeros((len(xs), 3), np.float32)
    cnt = np.zeros(len(xs), np.float32)

    for dd in range(1, 150):

        for sgn in (1, -1):

            t2 = th + math.radians(dd * sgn)
            sx = np.clip(np.round(cx + r * np.cos(t2)), 0, W - 1).astype(int)
            sy = np.clip(np.round(cy + r * np.sin(t2) / k), 0, H - 1).astype(int)
            ok = todo & ~bad[sy, sx]
            acc[ok] += a[sy[ok], sx[ok]]
            cnt[ok] += 1

        todo = todo & (cnt == 0)

        if not todo.any():

            break

    got = cnt > 0
    out[ys[got], xs[got]] = acc[got] / cnt[got][:, None]
    done[got] = True


# 레코드 판 홈 (라벨 중심 타원). 판에 비친 주황 카트리지 빛은 가져오지 않는다
lu = XX - 416.0
lv = (YY - 294.0) * (136.0 / 112.0)
orange = (a[:, :, 0] > a[:, :, 1] + 45) & (a[:, :, 0] > 110) & (np.sqrt(lu * lu + lv * lv) > 150)
fill(416.0, 294.0, 136.0 / 112.0, 0, float(__import__('sys').argv[1]), orange)

# 판 가장자리 은색 테 (접시 중심 타원)
fill(417.0, 317.0, 387.0 / 302.0, 0, 405, np.zeros((H, W), bool))
inside = done

# 판 밖 (나무 · 받침): 둘레에서 메워 그린다
rest = np.zeros((H, W), np.uint8)
rest[ys[~inside], xs[~inside]] = 255
img = cv2.inpaint(out.astype(np.uint8)[:, :, ::-1].copy(), rest, 7, cv2.INPAINT_TELEA)[:, :, ::-1]
im0 = Image.fromarray(img)
soft = im0.filter(ImageFilter.GaussianBlur(1.6))
im0.paste(soft, (0, 0), m.filter(ImageFilter.MaxFilter(15)).filter(ImageFilter.GaussianBlur(2)))
img = np.array(im0)
Image.fromarray(img).save(OUT + 'turntable0.png')
