# 스킨 1 (PC) 꺼내기 효과용 그림: DECK A 카세트 칸을 잘라 문 · 테이프 · 빈 칸 세 장으로 나눈다
#   door-frame.png : 문 (테이프 자리는 비움)
#   door-tape.png  : 테이프
#   door-back.png  : 문이 열린 뒤 보이는 빈 데크 칸
from PIL import Image, ImageDraw, ImageFilter

SRC = 'renderer/skins/skin1/skin.webp'
OUT = 'renderer/skins/skin1/'
DOOR = (431, 561, 356, 138)          # 문 (스킨 그림 좌표)
TAPE = (458, 574, 304, 98)           # 문 안의 테이프 (스킨 그림 좌표)

im = Image.open(SRC).convert('RGBA')
door = im.crop((DOOR[0], DOOR[1], DOOR[0] + DOOR[2], DOOR[1] + DOOR[3]))
tape = im.crop((TAPE[0], TAPE[1], TAPE[0] + TAPE[2], TAPE[1] + TAPE[3]))

tx = TAPE[0] - DOOR[0]
ty = TAPE[1] - DOOR[1]

# 테이프 모서리 둥글게
m = Image.new('L', tape.size, 0)
ImageDraw.Draw(m).rounded_rectangle((0, 0, tape.width - 1, tape.height - 1), 7, fill=255)
tape.putalpha(m)
tape.save(OUT + 'door-tape.png')

# 문: 테이프 자리를 뚫는다
hole = Image.new('L', door.size, 255)
ImageDraw.Draw(hole).rounded_rectangle((tx, ty, tx + TAPE[2] - 1, ty + TAPE[3] - 1), 7, fill=0)
a = door.getchannel('A')
door.putalpha(Image.composite(a, hole, hole))
door.save(OUT + 'door-frame.png')

# 빈 칸: 휴대폰 카세트 데크의 속 그림(위쪽 기계 장치)을 PC 칸 크기에 맞춰 깐다
back = im.crop((DOOR[0], DOOR[1], DOOR[0] + DOOR[2], DOOR[1] + DOOR[3])).convert('RGB')
mech = Image.open('tools/deck-back-android.webp').convert('RGB')
mech = mech.resize((DOOR[2], round(mech.height * DOOR[2] / mech.width)), Image.LANCZOS).crop((0, 0, DOOR[2], DOOR[3]))
inner = Image.new('L', back.size, 0)
ImageDraw.Draw(inner).rounded_rectangle((6, 6, DOOR[2] - 7, DOOR[3] - 7), 10, fill=255)
inner = inner.filter(ImageFilter.GaussianBlur(1.5))
back = Image.composite(mech, back, inner)
back.save(OUT + 'door-back.png')
print('ok', door.size, tape.size)
