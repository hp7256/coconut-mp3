# 카세트 릴(허브) 그림을 정확한 원으로 새로 그린다 (돌려도 흔들리지 않게)
from PIL import Image, ImageDraw, ImageFilter
import math

S = 8                  # 크게 그려서 줄인다 (가장자리 매끄럽게)
N = 36                 # 최종 크기 (px)
C = N * S / 2
im = Image.new('RGBA', (N * S, N * S), (0, 0, 0, 0))
px = im.load()

# 어두운 허브: 가운데가 조금 밝고 바깥으로 갈수록 어두움, 가장자리는 부드럽게 투명
for y in range(N * S):

    for x in range(N * S):

        r = math.hypot(x + 0.5 - C, y + 0.5 - C) / S

        if r > 17.2:

            continue

        t = min(1.0, r / 16.5)
        c0 = (46, 46, 44)
        c1 = (17, 16, 12)
        col = tuple(int(c0[i] + (c1[i] - c0[i]) * t ** 1.3) for i in range(3))
        a = 255 if r < 16.3 else int(255 * (17.2 - r) / 0.9)
        px[x, y] = col + (a,)

d = ImageDraw.Draw(im)

# 톱니 6개 (반지름 14.9, 위쪽부터 60도마다), 반지름 방향으로 조금 긴 둥근 막대
for k in range(6):

    ang = math.radians(-90 + 60 * k)
    ca, sa = math.cos(ang), math.sin(ang)
    r0, r1, w = 13.3 * S, 16.0 * S, 1.35 * S
    pts = []

    for rr, side in ((r0, -1), (r1, -1), (r1, 1), (r0, 1)):

        pts.append((C + rr * ca - side * w * sa, C + rr * sa + side * w * ca))

    d.polygon(pts, fill=(222, 222, 214, 255))
    d.ellipse([C + r0 * ca - w, C + r0 * sa - w, C + r0 * ca + w, C + r0 * sa + w], fill=(222, 222, 214, 255))
    d.ellipse([C + r1 * ca - w, C + r1 * sa - w, C + r1 * ca + w, C + r1 * sa + w], fill=(222, 222, 214, 255))

# 가운데 축
d.ellipse([C - 2.2 * S, C - 2.2 * S, C + 2.2 * S, C + 2.2 * S], fill=(120, 120, 116, 255))
d.ellipse([C - 1.1 * S, C - 1.1 * S, C + 1.1 * S, C + 1.1 * S], fill=(200, 200, 194, 255))

im = im.resize((N * 4, N * 4), Image.LANCZOS)   # 4배 크기로 저장 (크게 띄워도 선명)
im.save('renderer/skins/skin1/reel.png')
