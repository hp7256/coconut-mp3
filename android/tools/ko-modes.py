# 세로 스킨 모드 버튼의 영어 글자(RADIO · FOLDER · PLAYLIST) 지우기
# 한글 글자는 화면에서 (휴대폰 글꼴로) 그린다: skins-portrait.js 의 modes[].ko
# 버튼 바탕은 줄마다 거의 같은 색이라, 줄마다 어두운 쪽 색으로 글자 자리를 칠한다.
#
# 사용: python3 ko-modes.py ../web/skins

import sys
import numpy as np
from PIL import Image

ROOT = sys.argv[1]

# 스킨, 지울 곳 [x0, x1, y0, y1] 들
AREAS = {
    'p1': [[74, 187, 337, 374], [74, 187, 394, 431], [74, 187, 451, 488]],
    'p2': [[468, 556, 268, 311], [638, 736, 268, 311], [810, 910, 268, 311]]
}

for name, boxes in AREAS.items():

    path = ROOT + '/' + name + '/skin.webp'
    a = np.array(Image.open(path).convert('RGB')).astype(float)

    for (x0, x1, y0, y1) in boxes:

        for y in range(y0, y1):

            row = a[y, x0:x1]
            lum = row.sum(1)
            # 글자(밝은 점)를 빼고 바탕색: 밝기가 아래쪽 30% 인 점들의 평균
            keep = lum <= np.percentile(lum, 30)
            a[y, x0:x1] = row[keep].mean(0)

    Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save(path, quality=92, method=6)
    print(name, 'ok')
