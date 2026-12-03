# 스킨 1 꺼내기(EJECT): 큰 참고 그림(tools/deck-open-ref.png)에서 문 · 데크 안쪽 · 테이프 그림을 뽑아낸다
#   다 열렸을 때 화면이 참고 그림과 똑같이 겹치도록, 문은 참고 그림의 젖혀진 문을 펴서(원근 되돌리기) 만든다
#   - door-back.png   데크 칸 (테두리 + 안쪽 기계)
#   - door-tape.png   테이프 (칸 그림 위에서 따로 움직인다)
#   - door-frame.png  펴 놓은 문틀 (유리 자리는 뚫림)
#   - door-glass.png  유리에 비친 대각선 반사 + 윗테 그늘 (반투명, 문에 붙어 함께 움직인다)
#   - door-edge.png   문 윗면 (두께)
#   - door-reel-l.png · door-reel-r.png  돌아가는 릴
#   - skin.webp       닫힌 문을 그려 넣은 스킨 그림 (tools/skin1-nodoor.webp 에서 새로 만든다)
#   좌표 계산은 tools/doorgeo.py, 실행: python3 tools/make-door-ref.py [확인용 그림 폴더]
import os
import sys

import cv2
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import doorgeo as G

D = 'renderer/skins/skin1/'
DBG = sys.argv[1] if len(sys.argv) > 1 else ''

ref = cv2.imread('tools/deck-open-ref.png').astype(np.float32)
H, W = ref.shape[:2]
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
yi = yy.astype(np.int32)

# 참고 그림에서 잰 값
HOLE = (26.5, 27.0, 286.5, 137.0)        # 문틀의 유리 자리 (문 좌표, PC px)
HOLE_R = 5.5
DOOR_R = 7.0                             # 문 모서리 둥글기
CAS = (157, 1022)                        # 테이프 좌우
REEL_Y = 448.0                           # 릴 중심 높이
REEL_X = (412.0, 777.0)
MIRROR2 = 1189                           # 테이프 좌우 대칭축 x 2
VEIL = (995.26, -0.8188)                 # 유리 반사 경계선: x = a + b*y (왼쪽이 뿌연 쪽)
BEZEL = (31.5, 104.0, 1128.5, 701.0)     # 데크 칸 테두리 바깥 (아래쪽은 위를 뒤집어 만든다)
BAY_BOTTOM = 689
SHIFT = -9                               # 테이프를 유리창 한가운데로 (참고 그림은 조금 오른쪽에 있다)


def door_quad(u0, v0, u1, v1):

    return np.float32([G.bay_to_ref(G.door_to_bay(u, v)) for u, v in ((u0, v0), (u1, v0), (u1, v1), (u0, v1))])


def poly_mask(quad):

    m = np.zeros((H, W), np.uint8)
    cv2.fillConvexPoly(m, np.int32(np.round(quad)), 255)

    return m


def u8(a):

    return np.clip(a, 0, 255).astype(np.uint8)


# ───────── 1. 유리 반사 걷어내기 (테이프 원래 모습) ─────────
hole = poly_mask(door_quad(HOLE[0], HOLE[1], HOLE[2], HOLE[3]))
inner = cv2.erode(hole, np.ones((13, 13), np.uint8)) > 0
line = VEIL[0] + VEIL[1] * yy
mx = np.clip(MIRROR2 - xx, 0, W - 1).astype(np.int32)
B = cv2.GaussianBlur(ref, (0, 0), 5)
Bm = B[yi, mx]
valid = inner & (xx < line - 12) & (mx > line + 12) & inner[yi, mx]
B2 = cv2.GaussianBlur(ref, (0, 0), 1.5)
ey = np.arange(404, 614)
ex = VEIL[0] + VEIL[1] * ey
eL = B2[ey, np.round(ex - 6).astype(int)]
eR = B2[ey, np.round(ex + 6).astype(int)]


def basis(X, Y):

    x = (X - 400) / 300
    y = (Y - 500) / 100

    return np.stack([np.ones_like(x), x, y, x * x, x * y, y * y, x * x * x, x * x * y, x * y * y, y * y * y], 1)


X = np.concatenate([xx[valid], ex - 6])
Y = np.concatenate([yy[valid], ey.astype(np.float32)])
wt = np.concatenate([np.ones(int(valid.sum())), np.full(len(ey), 60.0)])
A0 = basis(X, Y)
veil = np.zeros_like(ref)
gain = np.zeros(3, np.float32)

for c in range(3):

    v = np.concatenate([B[..., c][valid], eL[:, c]])
    s = np.concatenate([Bm[..., c][valid], eR[:, c]])
    A = np.concatenate([A0, s[:, None]], 1)
    w = wt.copy()

    for _ in range(10):

        k = np.linalg.lstsq(A * w[:, None], v * w, rcond=None)[0]
        r = v - A @ k
        w = wt / np.maximum(1, np.abs(r) / (np.median(np.abs(r)) * 1.5 + 1e-3))

    veil[..., c] = (basis(xx.ravel(), yy.ravel()) @ k[:-1]).reshape(H, W)
    gain[c] = k[-1]

a = (np.clip((line - xx) / 1.2 + 0.5, 0, 1) * (hole > 0))[..., None]
clean = ref * (1 - a) + ((ref - np.clip(veil, 0, 255)) / gain) * a
seam = ((np.abs(xx - line) < 1.8) & (hole > 0)).astype(np.uint8) * 255
clean = cv2.inpaint(u8(clean), seam, 3, cv2.INPAINT_TELEA).astype(np.float32)

# ───────── 2. 라벨: MY MIXTAPE 지우고 손글씨 OLD POPS ─────────
LX0, LX1, LY0, LY1 = 340, 790, 287, 330
lab = u8(clean[LY0:LY1, LX0:LX1])
ink = (lab.mean(axis=2) < 125).astype(np.uint8) * 255
ink = cv2.dilate(ink, np.ones((7, 7), np.uint8))
clean[LY0:LY1, LX0:LX1] = cv2.inpaint(lab, ink, 6, cv2.INPAINT_TELEA)

# 라벨 아래쪽 (문에 가려 안 보이던 곳): 라벨 위쪽을 뒤집어 잇는다
cas = clean.copy()

for i in range(27):

    cas[330 + i, CAS[0]:CAS[1]] = clean[292 - i, CAS[0]:CAS[1]]

# A 글자 다리 잇기
for y in range(330, 343):

    d = (y - 328) * 0.42

    for x0, x1 in ((267 - d, 274 - d), (290 + d, 298 + d)):

        for x in range(int(x0) - 1, int(x1) + 2):

            cov = max(0.0, min(x + 1, x1) - max(x, x0))
            cas[y, x] = cas[y, x] * (1 - cov) + np.float32((24, 23, 22)) * cov

# 손글씨 (원래 PC 스킨 라벨에서 오려 둔 것)
hw = cv2.imread('tools/label-oldpops.png').astype(np.float32)[6:29, 38:172]
hl = hw.mean(axis=2)
paper = np.percentile(hl, 80)
ia = np.clip((paper - 18 - hl) / (paper - 18 - 28), 0, 1)
SC = 2.45
ia = cv2.resize(ia, None, fx=SC, fy=SC, interpolation=cv2.INTER_CUBIC)
ia = np.clip((ia - 0.25) / 0.5, 0, 1)
ih, iw = ia.shape
TX, TY = 392, 275
reg = cas[TY:TY + ih, TX:TX + iw]
cas[TY:TY + ih, TX:TX + iw] = reg * (1 - ia[..., None] * 0.94) + np.float32((26, 24, 24)) * ia[..., None] * 0.94
print('OLD POPS', (TX, TY, iw, ih))

# ───────── 3. 테이프에서 문 윗테에 가려 있던 곳: 릴 중심을 기준으로 아래쪽을 뒤집어 만든다 ─────────
src = cas.copy()

for y in range(357, 441):

    my = int(round(2 * REEL_Y - y))
    t = np.clip((y - 408) / 32.0, 0, 1)
    t = t * t * (3 - 2 * t)                      # 문 윗테 그림자가 진 곳은 서서히 원래 그림으로
    cas[y, CAS[0]:CAS[1]] = src[my, CAS[0]:CAS[1]] * (1 - t) + src[y, CAS[0]:CAS[1]] * t

# ───────── 3-1. 테이프를 창 한가운데로 옮긴다 (유리 반사는 유리에 붙어 있으니 그대로) ─────────
def shift_cas(img):

    out = img.copy()
    out[206:626, CAS[0] + SHIFT:CAS[1] + SHIFT] = img[206:626, CAS[0]:CAS[1]]
    out[206:626, CAS[1] + SHIFT:CAS[1]] = img[206:626, CAS[1] + 1:CAS[1] + 5].mean(axis=1, keepdims=True)

    return out


clean = shift_cas(clean)
cas = shift_cas(cas)

# ───────── 4. 데크 칸 (문을 뗀 모습) ─────────
back = ref.copy()
front = poly_mask(door_quad(0, 0, G.DOOR[2], G.DOOR[3]))
cv2.rectangle(front, (int(G.DOOR_TL[0]) - 2, 329), (int(G.DOOR_TR[0]) + 3, 352), 255, -1)
front = cv2.dilate(front, np.ones((7, 7), np.uint8)) > 0
back[front] = (10, 10, 10)

# 유리 너머로 보이는 곳 + 문 위로 보이는 테이프
see = cv2.erode(hole, np.ones((3, 3), np.uint8)) > 0
back[see] = clean[see]
back[206:441, CAS[0] + SHIFT:CAS[1]] = cas[206:441, CAS[0] + SHIFT:CAS[1]]

# 유리창 옆테에 가려 있던 테이프 가장자리: 바로 옆을 이어 붙인다
hq = door_quad(HOLE[0], HOLE[1], HOLE[2], HOLE[3])

for y in range(441, 617):

    t = (y - hq[0][1]) / (hq[3][1] - hq[0][1])
    xl = int(hq[0][0] + (hq[3][0] - hq[0][0]) * t) + 4
    xr = int(hq[1][0] + (hq[2][0] - hq[1][0]) * t) - 4

    if xl > CAS[0] + SHIFT:

        back[y, CAS[0] + SHIFT:xl] = back[y, xl]

    if xr < CAS[1]:

        back[y, xr:CAS[1]] = back[y, xr - 1]

# 테이프 아래쪽 (문 아랫테에 가려 있던 곳): 문이 완전히 누우면 보인다. 맨 아랫줄을 이어 내리고 바닥은 어둡게
CAS_BOTTOM = 644
low = back[609:615].mean(axis=0)

for y in range(615, BAY_BOTTOM - 6):

    if y < CAS_BOTTOM:

        f = 1 - 0.35 * (y - 615) / (CAS_BOTTOM - 615)
        back[y, CAS[0] + SHIFT:CAS[1] + SHIFT] = low[CAS[0] + SHIFT:CAS[1] + SHIFT] * f

    elif y < CAS_BOTTOM + 2:

        back[y, CAS[0] + SHIFT:CAS[1] + SHIFT] = (58, 58, 58)

    else:

        back[y, 80:1083] = (8, 8, 8)

# 테이프 양옆 (지지대 · 안쪽 판): 위에 보이는 것을 아래로 이어 내리고 깊을수록 어둡게
top = back[320:324].mean(axis=0)

for y in range(324, CAS_BOTTOM + 2):

    t = np.clip((y - 332) / 120.0, 0, 1)
    f = 1 - 0.88 * t * t * (3 - 2 * t)

    for x0, x1 in ((80, CAS[0] + SHIFT), (CAS[1], 1083)):

        back[y, x0:x1] = top[x0:x1] * f

# 칸 테두리 옆 기둥과 그 안쪽 틈: 문에 가리지 않은 위쪽(180..240줄)을 그대로 이어 내린다
#   245줄부터는 열린 문 모서리의 반짝임 · 그림자가 테두리에 비쳐 있어 쓰지 않는다 (쓰면 옆 기둥에 얼룩 · 꺾인 자국이 남는다)
col = ref[180:240].mean(axis=0)

for y in range(245, BAY_BOTTOM):

    back[y, 28:62] = col[28:62]
    back[y, 1083:1132] = col[1083:1132]

    if y >= 324:

        back[y, 62:80] = col[62:80]

# 아래 테두리: 위 테두리를 뒤집어 붙인다 (모서리 둥글기까지)
flip = ref[::-1]
off = (BEZEL[1] + BEZEL[3]) - (H - 1)            # y → 뒤집은 그림의 줄
slab = np.zeros((H, W), bool)
slab[BAY_BOTTOM - 6:, :] = True
slab[int(BEZEL[3]) - 46:, :88] = True
slab[int(BEZEL[3]) - 46:, 1074:] = True
rows = np.clip(yi - int(round(off)), 0, H - 1)
back[slab] = flip[rows, xx.astype(np.int32)][slab]

# ───────── 4-1. 테이프를 칸 그림에서 떼어 낸다 (문이 열릴수록 조금씩 내려온다) ─────────
#   TAPE = 문이 참고 그림 각도일 때의 자리 (칸 안 좌표, PC px). 닫혔을 때는 TAPE_UP 만큼 위, 다 열리면 그만큼 더 아래
TAPE = (36, 32, 268, 136)
TAPE_UP = 9
tape_src = back.copy()
tx0, ty0 = G.bay_to_ref((TAPE[0], TAPE[1]))
tx1, ty1 = G.bay_to_ref((TAPE[0] + TAPE[2], TAPE[1] + TAPE[3]))
tm = np.zeros((H * 4, W * 4), np.uint8)
x0, x1 = (CAS[0] + SHIFT) * 4, (CAS[1] + SHIFT) * 4
cv2.rectangle(tm, (x0, 235 * 4), (x1, int(ty1 * 4) + 8), 255, -1)                # 몸통
cv2.rectangle(tm, (x0 + 6 * 4 + 20, 207 * 4), (x1 - 6 * 4 - 20, 240 * 4), 255, -1)     # 윗면 (양 끝이 조금 들어가 있고 둥글다)
cv2.rectangle(tm, (x0 + 6 * 4, 207 * 4 + 20), (x1 - 6 * 4, 240 * 4), 255, -1)

for cx in (x0 + 6 * 4 + 20, x1 - 6 * 4 - 20):

    cv2.circle(tm, (cx, 207 * 4 + 20), 20, 255, -1)

tm = cv2.resize(tm, (W, H), interpolation=cv2.INTER_AREA)
tape_rgba = np.dstack([u8(tape_src), tm])

# 테이프가 있던 자리: 테이프가 내려가면 보이는 위쪽은 바로 위의 기계를 이어 내리고, 아래는 어둡게
above = back[200:205].mean(axis=0)

for y in range(206, CAS_BOTTOM + 2):

    t = np.clip((y - 206) / 80.0, 0, 1)
    f = 1 - 0.92 * t * t * (3 - 2 * t)
    back[y, CAS[0] + SHIFT:CAS[1]] = np.maximum(above[CAS[0] + SHIFT:CAS[1]] * f, 8)

# 테두리 바깥은 투명 (둥근 모서리)
SS = 4
am = np.zeros((H * SS, W * SS), np.uint8)
R = 46 * SS
x0, y0, x1, y1 = [int(round(v * SS)) for v in BEZEL]
cv2.rectangle(am, (x0 + R, y0), (x1 - R, y1), 255, -1)
cv2.rectangle(am, (x0, y0 + R), (x1, y1 - R), 255, -1)

for cx, cy in ((x0 + R, y0 + R), (x1 - R, y0 + R), (x0 + R, y1 - R), (x1 - R, y1 - R)):

    cv2.circle(am, (cx, cy), R, 255, -1)

am = cv2.resize(am, (W, H), interpolation=cv2.INTER_AREA)
back_rgba = np.dstack([u8(back), am])

# ───────── 5. PC 크기로 옮기기 (2배 해상도로 저장, 스킨 그림에는 절반으로 줄여 넣는다) ─────────
Z = 4
bw, bh = G.BAY[2], G.BAY[3]
dw, dh = G.DOOR[2], G.DOOR[3]


def warp(img, M, size):

    return cv2.warpPerspective(img, M, size, flags=cv2.INTER_CUBIC | cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REPLICATE)


def half(img):

    return cv2.resize(img, (img.shape[1] // 2, img.shape[0] // 2), interpolation=cv2.INTER_AREA)


def rrect(w, h, x0, y0, x1, y1, r):

    m = np.zeros((h, w), np.uint8)
    x0, y0, x1, y1, r = [int(round(v)) for v in (x0, y0, x1, y1, r)]
    cv2.rectangle(m, (x0 + r, y0), (x1 - r, y1), 255, -1)
    cv2.rectangle(m, (x0, y0 + r), (x1, y1 - r), 255, -1)

    for cx, cy in ((x0 + r, y0 + r), (x1 - r, y0 + r), (x0 + r, y1 - r), (x1 - r, y1 - r)):

        cv2.circle(m, (cx, cy), r, 255, -1)

    return m


# 데크 칸
M = np.float32([[1 / (G.K * Z), 0, G.X0], [0, 1 / (G.K * Z), G.Y0], [0, 0, 1]])
back2 = half(warp(back_rgba, M, (bw * Z, bh * Z)))

# 테이프
M = np.float32([[1 / (G.K * Z), 0, tx0], [0, 1 / (G.K * Z), ty0], [0, 0, 1]])
tape2 = half(warp(tape_rgba, M, (TAPE[2] * Z, TAPE[3] * Z)))
tape2[-2:, :, 3] = 0

# 문틀 · 유리 (참고 그림의 젖혀진 문을 편다)
M = cv2.getPerspectiveTransform(np.float32([(0, 0), (dw * Z, 0), (dw * Z, dh * Z), (0, dh * Z)]), door_quad(0, 0, dw, dh))
flat = warp(u8(ref), M, (dw * Z, dh * Z))
outer = rrect(dw * Z, dh * Z, 0, 0, dw * Z - 1, dh * Z - 1, DOOR_R * Z)
hm = rrect(dw * Z, dh * Z, HOLE[0] * Z, HOLE[1] * Z, HOLE[2] * Z, HOLE[3] * Z, HOLE_R * Z)
frame2 = half(np.dstack([flat, cv2.subtract(outer, hm)]))

# 유리: 대각선 반사(왼쪽이 뿌연 쪽) + 윗테 그늘. 유리에 붙어 문과 함께 움직인다
#   참고 그림에서 잰 반사의 밝기(veil)를 '흰 막의 불투명도'로 바꾼다: 겹치면 어두운 곳이 그만큼 밝아진다
vo = np.clip(veil, 0, 255) * a
tint = vo.reshape(-1, 3).sum(axis=0) / vo.sum() * 3                              # 반사 빛깔 (거의 흰색)
vo = vo.mean(axis=2, keepdims=True) * tint
va = np.clip(vo.max(axis=2) / 236.0, 0, 1)
sh = np.clip(1 - (yy - hq[0][1]) / 40.0, 0, 1) ** 2 * 0.34 * (hole > 0)          # 윗테 바로 아래 그늘
ga = 1 - (1 - sh) * (1 - va)
gc = vo / np.maximum(ga, 1e-3)[..., None]
gl = warp(np.dstack([u8(gc), u8(ga * 255)]), M, (dw * Z, dh * Z))
gl[..., 3] = (gl[..., 3].astype(np.float32) * hm / 255).astype(np.uint8)
glass2 = half(gl)

# 문 윗면
eh = int(round(G.EDGE * Z))
M = cv2.getPerspectiveTransform(np.float32([(0, 0), (dw * Z, 0), (dw * Z, eh), (0, eh)]),
                                np.float32([G.bay_to_ref(G.door_to_bay(u, 0, q)) for u, q in ((0, G.EDGE), (dw, G.EDGE), (dw, 0), (0, 0))]))
ef = warp(u8(ref), M, (dw * Z, eh))
em = np.zeros((eh, dw * Z), np.uint8)
cv2.rectangle(em, (9 * Z, 0), (dw * Z - 9 * Z, eh), 255, -1)
cv2.ellipse(em, (9 * Z, eh), (7 * Z, eh), 0, 180, 270, 255, -1)
cv2.ellipse(em, (dw * Z - 9 * Z, eh), (7 * Z, eh), 0, 270, 360, 255, -1)
edge2 = half(np.dstack([ef, em]))

cv2.imwrite(D + 'door-back.png', back2)
cv2.imwrite(D + 'door-tape.png', tape2)
cv2.imwrite(D + 'door-frame.png', frame2)
cv2.imwrite(D + 'door-glass.png', glass2)
cv2.imwrite(D + 'door-edge.png', edge2)

# 릴 (돌아가는 부분): 닫힌 문 유리 너머로 보이는 자리에 겹쳐 돌린다
RS = 54                                          # PC 지름
rr = RS / 2 / G.K                                # 참고 그림 반지름
reels = []

for name, cx in (('l', REEL_X[0] + SHIFT), ('r', REEL_X[1] + SHIFT)):

    px, py = G.ref_to_bay((cx, REEL_Y))
    bx, by = int(round(px - RS / 2)), int(round(py - RS / 2))            # 칸 안 정수 자리
    rx, ry = G.bay_to_ref((bx, by))
    M = np.float32([[1 / (G.K * Z), 0, rx], [0, 1 / (G.K * Z), ry], [0, 0, 1]])
    img = warp(u8(cas), M, (RS * Z, RS * Z))
    m = np.zeros((RS * Z, RS * Z), np.uint8)
    cv2.circle(m, (RS * Z // 2, RS * Z // 2), RS * Z // 2 - 2, 255, -1)
    m = cv2.GaussianBlur(m, (0, 0), 2)
    cv2.imwrite(D + 'door-reel-' + name + '.png', half(np.dstack([img, m])))
    reels.append((G.BAY[0] + bx, G.BAY[1] + by - TAPE_UP, RS))                  # 닫혔을 때 자리

print('reels', reels)

# ───────── 6. 스킨 그림에 닫힌 모습 그려 넣기 ─────────
from PIL import Image

skin = np.asarray(Image.open('tools/skin1-nodoor.webp').convert('RGBA')).copy()
rgb = skin[..., :3].astype(np.float32)

# 원래 DECK A 판을 걷어내고 바탕 금속판으로 메운다
#   판이 있던 네모(바깥 흰 줄 · 그림자까지)의 네 가장자리 바로 밖에 남아 있는 진짜 바탕을 재서, 그 사이를 매끄럽게 잇는다
#   (예전에는 스피커 테의 어두운 빛깔까지 섞여 왼쪽에 얼룩이 생겼고, 판의 위 · 아래 흰 줄이 남아 있었다)
src = rgb.copy()
FX0, FX1, FY0, FY1 = 413, 799, 525, 718          # 메울 곳 [x0, x1) · [y0, y1)
RING = (188.79, 650.69, 222.11)                  # 왼쪽 스피커 테의 검은 바깥선 (원의 중심 x, y, 반지름)
RING_W = 7.3                                     # 바깥선 밖으로 이어지는 금속 띠의 너비
SHADOW = 0.30                                    # 테두리 밖 그늘의 세기
fw, fh = FX1 - FX0, FY1 - FY0
sy, sx = np.mgrid[FY0:FY1, FX0:FX1].astype(np.float32)
rho = np.hypot(sx + 0.5 - RING[0], sy + 0.5 - RING[1]) - RING[2]     # 테 바깥선에서 밖으로 잰 거리


def smooth(v, s):

    return cv2.GaussianBlur(v.reshape(-1, 1, v.shape[-1]).astype(np.float32), (0, 0), s, borderType=cv2.BORDER_REPLICATE).reshape(v.shape)


e_top = smooth(src[524, FX0:FX1], 10)
e_bot = smooth(src[718:721, FX0:FX1].mean(axis=0), 10)
r_raw = src[FY0:FY1, 799:804].mean(axis=1)                           # 오른쪽: DECK B 와의 사이에 남은 바탕
e_right = smooth(r_raw, 5)

# 왼쪽: 스피커 테와 판 사이에 바탕이 2칸 넘게 남아 있는 줄만 재고, 테가 붙어 있는 줄은 위아래에서 이어 준다
l_raw = np.full((fh, 3), np.nan, np.float32)

for i in range(fh):

    xe = int(np.ceil(RING[0] + np.sqrt(max(0.0, (RING[2] + RING_W + 1.5) ** 2 - (FY0 + i + 0.5 - RING[1]) ** 2))))

    if xe <= FX0 - 3:

        l_raw[i] = src[FY0 + i, max(xe, FX0 - 6):FX0].mean(axis=0)

known = ~np.isnan(l_raw[:, 0])
rows = np.arange(fh)
l_fill = np.stack([np.interp(rows, rows[known], l_raw[known, c]) for c in range(3)], axis=1).astype(np.float32)
e_left = smooth(l_fill, 5)


def pinned(e, c0, c1):

    # 가장자리 곡선의 양 끝을 모서리 값에 맞춘다
    t = np.linspace(0, 1, len(e), dtype=np.float32)[:, None]

    return e + (c0 - e[0]) * (1 - t) + (c1 - e[-1]) * t


c00, c10 = (e_top[0] + e_left[0]) / 2, (e_top[-1] + e_right[0]) / 2
c01, c11 = (e_bot[0] + e_left[-1]) / 2, (e_bot[-1] + e_right[-1]) / 2
pt, pb = pinned(e_top, c00, c10), pinned(e_bot, c01, c11)
pl, pr = pinned(e_left, c00, c01), pinned(e_right, c10, c11)
u = np.linspace(0, 1, fw, dtype=np.float32)[None, :, None]
v = np.linspace(0, 1, fh, dtype=np.float32)[:, None, None]
fill = ((1 - v) * pt[None] + v * pb[None] + (1 - u) * pl[:, None] + u * pr[:, None]
        - ((1 - u) * (1 - v) * c00 + u * (1 - v) * c10 + (1 - u) * v * c01 + u * v * c11))

# 금속 결 (가로 줄무늬): 양 끝은 바로 옆 진짜 바탕의 결을 잇고, 가운데는 비슷한 세기의 결을 만들어 넣는다
rng = np.random.default_rng(7)
h_right = (r_raw - e_right).mean(axis=1)
h_left = np.where(known, (l_fill - e_left).mean(axis=1), 0)
grain = cv2.GaussianBlur(rng.normal(0, 1, (fh, fw + 200)).astype(np.float32), (0, 0), sigmaX=22, sigmaY=0.45)[:, 100:-100]
grain *= h_right.std() / grain.std()
wl = np.exp(-(np.arange(fw) + 0.5) / 16.0)[None, :] * known[:, None]
wr = np.exp(-(fw - np.arange(fw) - 0.5) / 16.0)[None, :]
tex = grain * (1 - wl - wr) + h_left[:, None] * wl + h_right[:, None] * wr
fill += (tex + rng.normal(0, 0.8, (fh, fw)))[..., None]

# 스피커 테의 금속 띠: 판에 가려 있던 가장 불룩한 곳을 원을 따라 마저 그린다
band = np.zeros((fh, 3), np.float32)

for i in range(fh):

    xo = RING[0] + np.sqrt(max(0.0, RING[2] ** 2 - (FY0 + i + 0.5 - RING[1]) ** 2))      # 그 줄의 검은 바깥선
    x0, x1 = int(np.ceil(xo + 1.5)), int(min(np.floor(xo + RING_W - 1.0), 416)) + 1
    band[i] = src[FY0 + i, x0:max(x1, x0 + 2)].mean(axis=0)

band = smooth(band, 0.8)
cov = np.clip(RING_W - rho + 0.5, 0, 1)[..., None]                    # 띠가 덮는 정도 (가장자리는 부드럽게)
fill = fill * (1 - cov) + band[:, None] * cov
rgb[FY0:FY1, FX0:FX1] = fill

# 원래 그림의 띠가 그대로 남아 있는 곳(판이 덮지 않았던 곳)은 원래 그림을 쓴다
orig = src[FY0:FY1, FX0:FX1]
keep = (rho < RING_W - 1.2) & (sx <= 416) & (np.abs(orig - band[:, None]).max(axis=2) < 34)
rgb[FY0:FY1, FX0:FX1][keep] = orig[keep]

def over(dst, src, x, y):

    h, w = src.shape[:2]
    al = src[..., 3:4].astype(np.float32) / 255
    dst[y:y + h, x:x + w] = dst[y:y + h, x:x + w] * (1 - al) + src[..., 2::-1].astype(np.float32) * al


back1 = half(back2)
frame1 = half(frame2)

# 테두리가 바탕에 얹힌 느낌: 테두리 바로 밖에 옅은 그늘 (아래쪽이 조금 더 짙다)
PAD = 12
sm = np.zeros((G.BAY[3] + PAD * 2, G.BAY[2] + PAD * 2), np.float32)
sm[PAD:-PAD, PAD:-PAD] = back1[..., 3] / 255.0
sm = cv2.GaussianBlur(sm, (0, 0), 1.7)
sm = np.maximum(sm, np.roll(cv2.GaussianBlur(sm, (0, 0), 1.2), 2, axis=0))
rgb[G.BAY[1] - PAD:G.BAY[1] + G.BAY[3] + PAD, G.BAY[0] - PAD:G.BAY[0] + G.BAY[2] + PAD] *= (1 - SHADOW * sm)[..., None]
over(rgb, back1, G.BAY[0], G.BAY[1])
over(rgb, half(tape2), G.BAY[0] + TAPE[0], G.BAY[1] + TAPE[1] - TAPE_UP)
over(rgb, frame1, G.BAY[0] + G.DOOR[0], G.BAY[1] + G.DOOR[1])
over(rgb, half(glass2), G.BAY[0] + G.DOOR[0], G.BAY[1] + G.DOOR[1])
skin[..., :3] = u8(rgb)
Image.fromarray(skin).save(D + 'skin.webp', 'WEBP', quality=93, method=6)
print('door: back %s  box %s  angle %.2f  persp %.0f  edge %.2f' % (list(G.BAY), list(G.DOOR), G.ANG, G.PERSP, G.EDGE))
print('tape (닫혔을 때):', [G.BAY[0] + TAPE[0], G.BAY[1] + TAPE[1] - TAPE_UP, TAPE[2], TAPE[3]], ' 참고 그림 각도에서 +%d' % TAPE_UP)

if DBG:

    cv2.imwrite(DBG + '/clean.png', u8(clean))
    cv2.imwrite(DBG + '/cas.png', u8(cas))
    cv2.imwrite(DBG + '/back.png', u8(back))
