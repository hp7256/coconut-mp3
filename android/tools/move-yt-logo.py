# 세로 스킨 유튜브 로고를 링크 상자의 세로 가운데로 옮기기
# 로고 자리를 바탕색으로 지우고, 로고만(바탕과 다른 점) 오려 새 자리에 붙인다.
# 한 번만 돌린다.
#
# 사용: python3 move-yt-logo.py ../web/skins

import sys
import numpy as np
from PIL import Image

ROOT = sys.argv[1]

# 스킨, 로고 [x0, y0, x1, y1], 바탕을 볼 x 범위, 옮길 거리(아래로)
LOGOS = {
    'p1': ([56, 527, 222, 568], (34, 50), 37),
    'p2': ([36, 600, 214, 646], (216, 222), 18)
}

for name, (box, bx, dy) in LOGOS.items():

    path = ROOT + '/' + name + '/skin.webp'
    a = np.array(Image.open(path).convert('RGB')).astype(float)
    x0, y0, x1, y1 = box

    logo = a[y0:y1, x0:x1].copy()
    alpha = np.zeros(logo.shape[:2])

    # 줄마다 바탕색, 바탕과 많이 다른 점이 로고
    for i, y in enumerate(range(y0, y1)):

        bg = np.median(a[y, bx[0]:bx[1]], 0)
        diff = np.abs(logo[i] - bg).max(1)
        alpha[i] = np.clip((diff - 12) / 40, 0, 1)
        a[y, x0:x1] = bg

    # 로고 위쪽 몇 줄(반짝이는 테 바로 밑)도 바탕색으로
    for y in range(y0 - 6, y0):

        a[y, x0:x1] = np.median(a[y, bx[0]:bx[1]], 0)

    # 새 자리 (바탕 위에 로고를 얹는다)
    for i, y in enumerate(range(y0 + dy, y1 + dy)):

        k = alpha[i][:, None]
        a[y, x0:x1] = a[y, x0:x1] * (1 - k) + logo[i] * k

    Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save(path, quality=92, method=6)
    print(name, 'ok')
