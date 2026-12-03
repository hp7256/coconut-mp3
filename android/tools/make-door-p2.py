# 세로 스킨 1 (p2) 카세트 데크 그림: 문틀을 좌우 대칭으로, 테이프 라벨을 PC 스킨 1 의 손글씨 OLD POPS 로, 모서리를 둥글게
#   door-frame.png : 은색 문틀 (좌우 대칭, 모서리 둥글게 24)
#   door-tape.png  : 테이프 (손글씨 OLD POPS 라벨)
#   door-back.png  : 문이 열린 뒤 보이는 데크 속 (모서리 둥글게 16)
#   skin.webp      : 닫혀 있을 때 보이는 데크도 같은 문틀 · 같은 테이프로 다시 그린다
# 여러 번 돌려도 결과가 같다 (원본은 tools/deck-*-android.webp)
from PIL import Image, ImageDraw, ImageChops

OUT = 'android/web/skins/p2/'
BOX = (22, 725)                      # skins-portrait.js 의 door.box 자리
TAPE = (54, 57, 468, 202)            # skins-portrait.js 의 door.tape
LB = (35, 19, 440, 64)               # 테이프 그림의 라벨 자리
HALF = 296                           # 문틀 유리창 가운데 (원본 좌표)


def rounded(im, r):

    m = Image.new('L', (im.width * 4, im.height * 4), 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, m.width - 1, m.height - 1), r * 4, fill=255)
    m = m.resize(im.size, Image.LANCZOS)
    out = im.copy()
    out.putalpha(ImageChops.multiply(im.getchannel('A'), m))

    return out


# 테이프: 라벨을 손글씨로
tape = Image.open('tools/deck-tape-android.webp').convert('RGB')
label = Image.open('renderer/skins/skin1/skin.webp').convert('RGB').crop((503, 577, 755, 607))
label = label.resize((LB[2] - LB[0], LB[3] - LB[1]), Image.LANCZOS)
lm = Image.new('L', label.size, 0)
ImageDraw.Draw(lm).rounded_rectangle((0, 0, label.width - 1, label.height - 1), 5, fill=255)
tape.paste(label, LB[:2], lm)
tape.save(OUT + 'door-tape.png')

# 문틀: 원본은 왼쪽 테두리가 굵고 오른쪽이 얇다 → 왼쪽 절반을 거울로 붙여 좌우를 똑같이 만들고, 글자만 원래 것을 가운데에 얹는다
src = Image.open('tools/deck-frame-android.webp').convert('RGBA')
W, H = src.size
left = src.crop((0, 0, HALF, H))
sym = Image.new('RGBA', (HALF * 2, H))
sym.paste(left, (0, 0))
sym.paste(left.transpose(Image.FLIP_LEFT_RIGHT), (HALF, 0))
sym.paste(src.crop((178, 6, 418, 44)), (HALF - 120, 6))      # CASSETTE DECK 글자
frame = sym.resize((W, H), Image.LANCZOS)
rounded(frame, 24).save(OUT + 'door-frame.png')

rounded(Image.open('tools/deck-back-android.webp').convert('RGBA'), 16).save(OUT + 'door-back.png')

# 스킨 그림: 닫힌 데크를 같은 테이프 · 같은 문틀로 다시 그린다
skin = Image.open(OUT + 'skin.webp').convert('RGBA')
deck = skin.crop((BOX[0], BOX[1], BOX[0] + W, BOX[1] + H))
deck.paste(tape.resize(TAPE[2:], Image.LANCZOS), TAPE[:2])
deck.alpha_composite(frame)
skin.paste(deck, BOX)
skin.save(OUT + 'skin.webp', quality=92, method=6)

print('ok')
