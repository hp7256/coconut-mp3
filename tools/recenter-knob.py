# 노브 그림: 금속 결이 모이는 꼭짓점(ax, ay)을 그림 한가운데로 옮기고 둥글게 다시 자른다
# 사용: python3 recenter-knob.py 원본.png 결과.png ax ay 확대율
from PIL import Image, ImageDraw
import sys

src = Image.open(sys.argv[1]).convert('RGBA')
W = src.width
ax, ay = float(sys.argv[3]), float(sys.argv[4])
k = float(sys.argv[5])                     # 옮긴 쪽 가장자리가 비지 않게 살짝 키움
S = 4                                      # 크게 만들어 매끄럽게
big = src.resize((W * S, W * S), Image.LANCZOS)

# 출력 (u, v) → 원본 (x, y) = 꼭짓점 + (u - 가운데) / k
cx = W * S / 2
a = 1 / k
coeffs = (a, 0, ax * S - cx * a, 0, a, ay * S - cx * a)
moved = big.transform(big.size, Image.AFFINE, coeffs, resample=Image.BICUBIC)

mask = Image.new('L', big.size, 0)
ImageDraw.Draw(mask).ellipse([1 * S, 1 * S, (W - 1) * S, (W - 1) * S], fill=255)
moved.putalpha(mask)
moved.resize((W * 2, W * 2), Image.LANCZOS).save(sys.argv[2])
