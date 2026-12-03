# 세로 스킨 1 (p2) 꺼내기 효과용 그림: 테이프 라벨을 PC 스킨 1 의 손글씨 OLD POPS 로, 문 · 열린 칸 모서리를 둥글게
#   door-tape.png  : 테이프 (손글씨 OLD POPS 라벨)
#   skin.webp      : 닫혀 있을 때 보이는 테이프 라벨도 같은 손글씨로
#   door-frame.png : 은색 문틀 (모서리 둥글게 24)
#   door-back.png  : 문이 열린 뒤 보이는 데크 속 (모서리 둥글게 16)
from PIL import Image, ImageDraw, ImageChops

OUT = 'android/web/skins/p2/'
LB = (35, 19, 440, 64)               # 테이프 그림의 라벨 자리

tape = Image.open('tools/deck-tape-android.webp').convert('RGB')
label = Image.open('renderer/skins/skin1/skin.webp').convert('RGB').crop((503, 577, 755, 607))
label = label.resize((LB[2] - LB[0], LB[3] - LB[1]), Image.LANCZOS)

lm = Image.new('L', label.size, 0)
ImageDraw.Draw(lm).rounded_rectangle((0, 0, label.width - 1, label.height - 1), 5, fill=255)
tape.paste(label, LB[:2], lm)
tape.save(OUT + 'door-tape.png')

# 닫혀 있을 때 보이는 스킨 그림의 라벨도 같은 손글씨로 (열릴 때 글자가 바뀌어 보이지 않게)
TX, TY = 78, 782                     # 스킨 그림에서 테이프가 놓인 자리
skin = Image.open(OUT + 'skin.webp').convert('RGBA')
skin.paste(label, (TX + LB[0], TY + LB[1]), lm)
skin.save(OUT + 'skin.webp', quality=92, method=6)

for f, src, r in (('door-back.png', 'tools/deck-back-android.webp', 16), ('door-frame.png', 'tools/deck-frame-android.webp', 24)):

    im = Image.open(src).convert('RGBA')
    m = Image.new('L', (im.width * 4, im.height * 4), 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, m.width - 1, m.height - 1), r * 4, fill=255)
    m = m.resize(im.size, Image.LANCZOS)
    im.putalpha(ImageChops.multiply(im.getchannel('A'), m))
    im.save(OUT + f)

print('ok')
