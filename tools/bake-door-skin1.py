# 스킨 1: DECK A 자리에 닫힌 은색 카세트 문(테이프 + 문틀)을 스킨 그림에 그려 넣는다
#   → 평소 모습과 꺼내기(EJECT) 때 열리는 문이 같은 그림이라 깜빡이거나 모양 · 색이 바뀌지 않는다
#   릴(돌아가는 톱니)도 테이프 그림의 허브를 잘라 만든다 (door-reel.png)
#   먼저 tools/make-door-pc.py 로 door-*.png 를 만들어 둘 것. 한 번만 돌린다 (원본은 git 기록에)
from PIL import Image, ImageDraw

D = 'renderer/skins/skin1/'
BOX = (418, 529)                     # skins.js door.box
TAPE = (37, 37)                      # skins.js door.tape
REELS = ((92, 71), (223, 71))        # 테이프 그림 안 릴 중심 (door-tape.png 좌표)
R = 18                               # 릴 반지름

im = Image.open(D + 'skin.webp').convert('RGBA')
tape = Image.open(D + 'door-tape.png').convert('RGBA')
frame = Image.open(D + 'door-frame.png').convert('RGBA')

im.alpha_composite(tape, (BOX[0] + TAPE[0], BOX[1] + TAPE[1]))
im.alpha_composite(frame, BOX)
im.save(D + 'skin.webp', 'WEBP', quality=92, method=6)

cx, cy = REELS[0]
reel = tape.crop((cx - R, cy - R, cx + R, cy + R)).resize((R * 8, R * 8), Image.LANCZOS)
m = Image.new('L', reel.size, 0)
ImageDraw.Draw(m).ellipse((0, 0, reel.width - 1, reel.height - 1), fill=255)
reel.putalpha(m)
reel.resize((R * 2, R * 2), Image.LANCZOS).save(D + 'door-reel.png')
print('ok')
