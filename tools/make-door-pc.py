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

# 빈 칸: 문 그림의 테이프 자리를 거의 검게 + 안쪽 그림자
back = im.crop((DOOR[0], DOOR[1], DOOR[0] + DOOR[2], DOOR[1] + DOOR[3])).convert('RGB')
dark = Image.new('RGB', back.size, (12, 12, 12))
d = ImageDraw.Draw(dark)

for i in range(4):

    y = ty + 20 + i * 18
    d.line((tx + 16, y, tx + TAPE[2] - 16, y), fill=(22, 22, 22), width=1)

for cx in (tx + 92, tx + 212):

    d.ellipse((cx - 9, ty + 48 - 9, cx + 9, ty + 48 + 9), outline=(48, 48, 48), width=2)

inner = Image.new('L', back.size, 0)
ImageDraw.Draw(inner).rounded_rectangle((tx - 14, ty - 6, tx + TAPE[2] + 13, ty + TAPE[3] + 10), 10, fill=255)
inner = inner.filter(ImageFilter.GaussianBlur(2))
back = Image.composite(dark, back, inner)
back.save(OUT + 'door-back.png')
print('ok', door.size, tape.size)
