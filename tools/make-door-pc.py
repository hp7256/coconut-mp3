# 스킨 1 (PC) 꺼내기 효과용 그림: 휴대폰 앱 카세트 데크(은색 문틀 · 테이프 · 데크 속)를 PC DECK A 칸 크기로 줄인다
#   door-frame.png : 은색 문틀 (가운데 유리 자리는 비어 있음)
#   door-tape.png  : 테이프 (OLD POPS)
#   door-back.png  : 문이 열린 뒤 보이는 데크 속
from PIL import Image

OUT = 'renderer/skins/skin1/'
W, H = 388, 185                      # skins.js 의 door.box 크기
TAPE = (315, 131)                    # skins.js 의 door.tape 크기

# 휴대폰 문틀 그림은 왼쪽 테두리가 굵고 오른쪽이 얇다 → 왼쪽 절반을 거울로 붙여 좌우를 똑같이 만들고, 글자만 원래 것을 가운데에 다시 얹는다
src = Image.open('tools/deck-frame-android.webp').convert('RGBA')
HALF = 295                                                   # 유리창 가운데 (원본 좌표)
left = src.crop((0, 0, HALF, src.height))
sym = Image.new('RGBA', (HALF * 2, src.height))
sym.paste(left, (0, 0))
sym.paste(left.transpose(Image.FLIP_LEFT_RIGHT), (HALF, 0))
text = src.crop((178, 6, 418, 44))                           # CASSETTE DECK 글자 (가운데 298)
sym.paste(text, (HALF - 120 - (298 - 298), 6))
sym.resize((W, H), Image.LANCZOS).save(OUT + 'door-frame.png')
Image.open('tools/deck-back-android.webp').convert('RGB').resize((W, H), Image.LANCZOS).save(OUT + 'door-back.png')
# 테이프 라벨은 PC 스킨 1 그림의 손글씨 OLD POPS 라벨로 바꿔 붙인다
from PIL import ImageDraw as _D

tape = Image.open('tools/deck-tape-android.webp').convert('RGB')
label = Image.open('renderer/skins/skin1/skin.webp').convert('RGB').crop((503, 577, 755, 607))
LB = (35, 19, 440, 64)                                        # 휴대폰 테이프 그림의 라벨 자리
label = label.resize((LB[2] - LB[0], LB[3] - LB[1]), Image.LANCZOS)
lm = Image.new('L', label.size, 0)
_D.Draw(lm).rounded_rectangle((0, 0, label.width - 1, label.height - 1), 5, fill=255)
tape.paste(label, LB[:2], lm)
tape.resize(TAPE, Image.LANCZOS).save(OUT + 'door-tape.png')
print('ok')

# 모서리 둥글게 (반지름 16): 열린 칸 · 문틀 모서리가 각져 보이지 않게
from PIL import ImageDraw, ImageChops

# 문틀 윗모서리는 문이 젖혀지면 납작해 보이므로 더 크게 (24)
for f, r in (('door-back.png', 16), ('door-frame.png', 24)):

    im = Image.open(OUT + f).convert('RGBA')
    m = Image.new('L', (im.width * 4, im.height * 4), 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, m.width - 1, m.height - 1), r * 4, fill=255)
    m = m.resize(im.size, Image.LANCZOS)
    im.putalpha(ImageChops.multiply(im.getchannel('A'), m))
    im.save(OUT + f)
