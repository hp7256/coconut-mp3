# 스킨 1 (PC) 꺼내기 효과용 그림: 휴대폰 앱 카세트 데크(은색 문틀 · 테이프 · 데크 속)를 PC DECK A 칸 크기로 줄인다
#   door-frame.png : 은색 문틀 (가운데 유리 자리는 비어 있음)
#   door-tape.png  : 테이프 (OLD POPS)
#   door-back.png  : 문이 열린 뒤 보이는 데크 속
from PIL import Image

OUT = 'renderer/skins/skin1/'
W, H = 374, 185                      # skins.js 의 door.box 크기
TAPE = (311, 131)                    # skins.js 의 door.tape 크기

Image.open('tools/deck-frame-android.webp').convert('RGBA').resize((W, H), Image.LANCZOS).save(OUT + 'door-frame.png')
Image.open('tools/deck-back-android.webp').convert('RGB').resize((W, H), Image.LANCZOS).save(OUT + 'door-back.png')
Image.open('tools/deck-tape-android.webp').convert('RGB').resize(TAPE, Image.LANCZOS).save(OUT + 'door-tape.png')
print('ok')
