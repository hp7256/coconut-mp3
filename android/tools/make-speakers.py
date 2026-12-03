# 가로 스킨 1 · 2 의 스피커를 그림에서 떼어 낸다 (가로 화면에 꽉 채울 때 스피커가 타원이 되지 않게)
#   skins/land/<스킨>-spkL.webp · spkR.webp : 스피커 (테두리 링까지, 바깥은 투명)
#   skins/land/<스킨>-bgL.webp · bgR.webp   : 스피커 자리를 금속판으로 메운 조각 (스피커 밑에 깐다)
#   화면에서는 조각은 몸체와 함께 늘어나고, 스피커는 늘어난 만큼 되돌려 원래 모양으로 그린다 (android-api.js 의 SPEAKERS)
#   실행하면 android-api.js 에 넣을 자리 값을 출력한다
import numpy as np
from PIL import Image, ImageFilter

OUT = 'android/web/skins/land/'
PAD = 4                              # 링 바깥으로 조금 더 (가장자리는 흐리게 섞는다)

# 스킨 그림에서 잰 스피커 링: 중심 x, y, 가로 반지름, 세로 반지름
SPEAKERS = {
    'skin1': {'L': (216, 655, 196, 213), 'R': (1399, 657, 196, 209)},
    'skin2': {'L': (220.5, 616, 181, 181), 'R': (1344.5, 617, 177, 181)}
}

# 스킨 1 은 스피커가 몸체 끝에 붙어 있어 바깥쪽 금속이 어둡다 (몸체 가장자리 그늘)
#   → 안쪽 금속으로 메우고, 바깥쪽 1/4 만 가장자리 그늘로 이어지게 한다
EDGE = {'skin1': 0.25}


def ellipse(w, h, cx, cy, rx, ry, soft):

    # 가장자리가 soft px 에 걸쳐 흐려지는 타원 (0~1)
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    d = np.sqrt(((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2)

    return np.clip((1 - d) * min(rx, ry) / soft + 0.5, 0, 1)


for name, sides in SPEAKERS.items():

    skin = np.asarray(Image.open('renderer/skins/%s/skin.webp' % name).convert('RGBA')).astype(np.float32)
    H, W = skin.shape[:2]
    rng = np.random.default_rng(3)

    for side, (cx, cy, rx, ry) in sides.items():

        rx += PAD
        ry += PAD
        x0, y0 = int(cx - rx - 12), int(cy - ry - 12)
        x1, y1 = int(cx + rx + 13), int(cy + ry + 13)
        x0, y0, x1, y1 = max(0, x0), max(0, y0), min(W, x1), min(H, y1)
        crop = skin[y0:y1, x0:x1].copy()
        h, w = crop.shape[:2]

        # 스피커
        spk = crop.copy()
        spk[..., 3] *= ellipse(w, h, cx - x0, cy - y0, rx, ry, 4)
        Image.fromarray(np.clip(spk, 0, 255).astype(np.uint8)).save(OUT + '%s-spk%s.webp' % (name, side), 'WEBP', quality=92, method=6)

        # 금속판 조각: 줄마다 스피커 양옆의 금속을 이어 붙인다 (결이 가로라 티가 나지 않는다)
        bg = crop.copy()

        rows = []

        for y in range(h):

            t = ((y + y0 - cy) / (ry + 3)) ** 2

            if t >= 1:

                continue

            half = (rx + 3) * np.sqrt(1 - t)
            xl = int(round(cx - x0 - half))
            xr = int(round(cx - x0 + half))
            a = crop[y, max(0, xl - 8):max(1, xl - 3), :3].mean(axis=0)
            b = crop[y, min(w - 1, xr + 3):min(w, xr + 8), :3].mean(axis=0)

            # 한쪽이 다른 칸(어두운 테두리)에 닿아 있으면 밝은 쪽 금속만 쓴다
            if a.mean() < b.mean() * 0.7:

                a = b

            elif b.mean() < a.mean() * 0.7:

                b = a

            rows.append((y, xl, xr, a, b))

        # 옆에 묻어 있던 그림자 · 얼룩이 줄무늬로 번지지 않게, 위아래 줄들의 가운데 값으로 고른다
        A = np.array([r[3] for r in rows])
        B = np.array([r[4] for r in rows])

        for i, (y, xl, xr, _, _) in enumerate(rows):

            lo, hi = max(0, i - 45), min(len(rows), i + 46)
            a = np.median(A[lo:hi], axis=0)
            b = np.median(B[lo:hi], axis=0)
            n = max(1, xr - xl)
            k = (np.arange(n) / n)[:, None]

            if name in EDGE:

                k = np.clip(k / EDGE[name], 0, 1) if side == 'L' else np.clip((k - 1 + EDGE[name]) / EDGE[name], 0, 1)
                k = k * k * (3 - 2 * k)

            g = np.convolve(rng.normal(0, 2.0, n + 24), np.ones(25) / 25, mode='valid')[:n] * 3
            line = rng.normal(0, 2.5)                                  # 줄마다 조금씩 다른 밝기 (가로 결)
            bg[y, max(0, xl):max(0, xl) + n, :3] = (a * (1 - k) + b * k + g[:, None] + line)[:w - max(0, xl)]

        # 줄 사이가 너무 딱딱하지 않게 세로로 아주 조금만 섞는다
        im = Image.fromarray(np.clip(bg, 0, 255).astype(np.uint8))
        soft = im.filter(ImageFilter.GaussianBlur(0.6))
        m = Image.fromarray((ellipse(w, h, cx - x0, cy - y0, rx + 3, ry + 3, 2) * 255).astype(np.uint8))
        im.paste(soft, (0, 0), m)

        # 조각도 타원 바깥은 투명 (몸체 바깥 투명한 곳은 그대로 투명)
        out = np.asarray(im).astype(np.float32)
        out[..., 3] = crop[..., 3] * ellipse(w, h, cx - x0, cy - y0, rx + 3, ry + 3, 8)       # 가장자리는 넓게 흐려 둘레 금속과 섞는다
        Image.fromarray(np.clip(out, 0, 255).astype(np.uint8)).save(OUT + '%s-bg%s.webp' % (name, side), 'WEBP', quality=92, method=6)
        print("%s %s: box: [%d, %d, %d, %d]" % (name, side, x0, y0, w, h))
