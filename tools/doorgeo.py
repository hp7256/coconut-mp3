# 스킨 1 꺼내기(EJECT) 문: 큰 참고 그림(tools/deck-open-ref.png) ↔ PC 화면 좌표 계산
#   참고 그림에서 잰 값으로 문이 젖혀지는 각도 · 원근을 구해, 다 열렸을 때 참고 그림과 똑같이 겹치게 한다
import math
import numpy as np

# 참고 그림(1200x896)에서 잰 값
DOOR_TL = (21.1, 349.5)              # 젖혀진 문 앞면 네 귀 (모서리 둥글기 전)
DOOR_TR = (1139.7, 349.5)
DOOR_BL = (76.7, 682.0)
DOOR_BR = (1084.9, 682.0)
EDGE_TOP = 331.5                     # 문 윗면(두께)이 보이는 맨 위

# PC 스킨 좌표 (스킨 그림 1618x972)
BAY = (440, 528, 340, 185)           # 데크 칸 (테두리 포함)
DOOR = (14, 5, 312, 174)             # 닫힌 문 (칸 안 좌표)

K = DOOR[2] / (DOOR_BR[0] - DOOR_BL[0])          # 참고 그림 1px = PC K px
X0 = DOOR_BL[0] - DOOR[0] / K                    # 칸 왼쪽 위의 참고 그림 좌표
Y0 = DOOR_BL[1] - (DOOR[1] + DOOR[3]) / K

S_TOP = (DOOR_TR[0] - DOOR_TL[0]) / (DOOR_BR[0] - DOOR_BL[0])
COS = (DOOR_BL[1] - DOOR_TL[1]) * K / (S_TOP * DOOR[3])
ANG = math.degrees(math.acos(COS))
SIN = math.sin(math.radians(ANG))
PERSP = S_TOP * DOOR[3] * SIN / (S_TOP - 1)      # PC px


def door_to_bay(u, v, q=0.0):

    # 문 위의 점 (u, v) [문 왼쪽 위 기준 PC px], q = 문 뒤쪽으로 들어간 깊이 → 다 열렸을 때 칸 안 좌표
    x = u - DOOR[2] / 2
    d = DOOR[3] - v                              # 경첩(문 아래)에서 위로 잰 거리
    y = d * COS + q * SIN
    z = d * SIN - q * COS
    s = PERSP / (PERSP - z)

    return (DOOR[0] + DOOR[2] / 2 + x * s, DOOR[1] + DOOR[3] - y * s)


def bay_to_ref(p):

    return (X0 + p[0] / K, Y0 + p[1] / K)


def ref_to_bay(p):

    return ((p[0] - X0) * K, (p[1] - Y0) * K)


def edge_depth():

    # 문 윗면이 참고 그림의 EDGE_TOP 까지 보이게 되는 문 두께 (PC px)
    lo, hi = 0.0, 40.0

    for _ in range(60):

        mid = (lo + hi) / 2

        if bay_to_ref(door_to_bay(DOOR[2] / 2, 0, mid))[1] > EDGE_TOP:

            lo = mid

        else:

            hi = mid

    return (lo + hi) / 2


EDGE = edge_depth()

if __name__ == '__main__':

    print('K %.5f  X0 %.2f  Y0 %.2f' % (K, X0, Y0))
    print('angle %.3f  persp %.1f  edge %.2f' % (ANG, PERSP, EDGE))

    for u, v in ((0, 0), (DOOR[2], 0), (0, DOOR[3]), (DOOR[2], DOOR[3])):

        print((u, v), '→ ref', tuple(round(c, 1) for c in bay_to_ref(door_to_bay(u, v))))
