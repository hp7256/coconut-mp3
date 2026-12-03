# 스킨 1: 오른쪽 스피커 위 (y 439~443) 가로 줄 지우기 → 바로 위 브러시 결로 덮는다
from PIL import Image

P = 'renderer/skins/skin1/skin.webp'
im = Image.open(P).convert('RGBA')
X0, X1 = 1446, 1598
Y0, Y1 = 439, 444

patch = im.crop((X0, Y0 - (Y1 - Y0) - 1, X1, Y0 - 1))
im.paste(patch, (X0, Y0))
im.save(P, 'WEBP', quality=92, method=6)
print('ok')
