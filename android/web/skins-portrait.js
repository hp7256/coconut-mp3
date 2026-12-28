// 안드로이드 세로 화면 스킨
// 사용자가 준 세로 그림을 정리해서 쓴다 (android/tools/make-portrait1.py 등)
// 좌표는 정리한 그림 기준 [x, y, 너비, 높이]

// 세로 스킨 2 (그림 p1): LP 플레이어 (라디오 다이얼 + LCD + 턴테이블) + 튜닝 · 볼륨 노브
window.SKINS.p1 = {
    name: '세로 스킨 2 · LP 플레이어',
    portrait: true,
    width: 898,
    height: 1660,
    fill: [0, 0, 898, 1660],
    dir: 'skins/p1/',
    imageModes: true,                 // 모드 버튼 · FM/AM 은 그림에 그려진 것을 쓴다
    modeFont: 21,                     // 그림 글자를 지운 모드 버튼의 한글 크기 (modes[].ko)
    imageBands: true,
    keyGlow: false,                   // 키 불빛 그림(glow-*.png) 없음
    version: { x: 379, y: 1614, w: 140, size: 14 },
    jack: { x: 434, y: 1566, r: 18 },
    menuButton: [36, 18, 67, 55],     // ≡ : 메뉴
    eqButton: [806, 16, 67, 62],      // 톱니 : 이퀄라이저
    cones: [
        { img: 'coneL.png', x: 66, y: 1366, s: 224 },
        { img: 'coneR.png', x: 608, y: 1366, s: 224 }
    ],
    keys: {
        play: [161, 98, 75, 55],
        pause: [241, 98, 77, 55],
        stop: [323, 98, 75, 55],
        rec: [403, 98, 77, 55],
        prev: [485, 98, 75, 55],
        rew: [565, 98, 77, 55],
        ff: [646, 98, 76, 55],
        next: [726, 98, 77, 55],
        eject: [806, 98, 77, 55]
    },
    power: [13, 98, 125, 55],
    powerLedOff: [30, 106, 40],
    modes: [
        { id: 'mp3', label: '내 음악 (MP3)', box: [18, 216, 174, 50] },
        { id: 'yt', label: 'YouTube 재생', box: [18, 273, 174, 50] },
        { id: 'radio', label: '라디오 (FM/AM)', box: [18, 330, 174, 50], ko: '라디오', tx: 76 },
        { id: 'folder', label: '폴더', box: [18, 387, 174, 50], ko: '폴더', tx: 76 },
        { id: 'list', label: '재생목록', box: [18, 444, 174, 50], ko: '재생목록', tx: 76 }
    ],
    bands: {
        FM: [235, 223, 115, 40],
        AM: [236, 266, 113, 35]
    },
    dial: { box: [370, 192, 501, 116], fm0: 438, fmStep: 19.125, ox: 404, k: 0.4873 },
    tuningKnob: { img: 'knobT.png', x: 222, y: 1187, s: 119, zero: 0 },
    volumeKnob: { img: 'knobV.png', x: 571, y: 1187, s: 119 },
    art: [31, 668, 334, 328],         // 검은 테두리까지 덮는다 (둥근 모서리는 android.css)
    artImg: 'art.webp',               // 앨범 칸 기본 사진 (사진을 넣으면 그 사진이 덮는다)
    yt: {
        input: [236, 533, 398, 100],      // 링크 칸(두 줄) 끝에 ✕ · 붙여넣기 · 링크 재생을 차례로 붙인다 (joined)
        lines: 2,
        clear: [634, 533, 70, 100],
        paste: [704, 533, 80, 100],
        play: [784, 533, 80, 100],       // 휴대폰에는 음원 추출이 없다
        joined: true,
        drawn: true,
        ytOnly: true,                     // 유튜브 링크만 붙여넣기
        placeholder: 'YouTube 링크'
    },
    lcd: {
        box: [216, 333, 667, 167],
        big: true,
        bigTime: { x: 0, y: 0, size: 10, hide: true },
        lyrics: [700, 403, 78, 42],
        title: { x: 466, y: 366, w: 300, h: 36, size: 30 },
        artist: { x: 480, y: 408 },
        album: { x: 480, y: 431 },
        elapsed: { x: 233, y: 466 },
        total: { x: 625, y: 466 },
        progress: { x: 298, y: 474, w: 300, glow: true },
        shuffle: [693, 455, 55, 40],
        repeat: [756, 455, 55, 40],
        list: [819, 455, 55, 40]
    },
    spectrum: { box: [226, 360, 240, 93], bars: 16, barW: 11, gap: 4 },
    playlist: {
        box: [390, 710, 473, 280], row: 58, font: 24, dim: [378, 665, 497, 333], count: [500, 680]
    },
    // 재생목록 자리에 턴테이블 (라디오일 때만 채널 목록이 보인다). 누르면 큰 재생목록
    turntable: { img: 'turntable.webp', box: [380, 665, 495, 333], label: { img: 'lplabel.png', cx: 588, cy: 812, rx: 68, ry: 56 } },
    plButtons: { boxes: [[-300, -300, 10, 10], [700, 666, 48, 38], [761, 666, 47, 38], [-300, -300, 10, 10], [-300, -300, 10, 10]] },      // 큰 재생목록은 왼쪽 PLAYLIST 버튼으로
    vu: [
        { box: [40, 1023, 388, 117], pivot: [196, 117], len: 128, min: -57, max: 65, hub: { img: 'hubL.png', x: 150, y: 89, w: 92, h: 26 } },
        { box: [469, 1023, 388, 117], pivot: [196, 117], len: 128, min: -57, max: 65, hub: { img: 'hubR.png', x: 150, y: 89, w: 92, h: 26 } }
    ],
    panel: [30, 650, 838, 480],
    bigList: { box: [30, 650, 838, 980], row: 92, font: 34 }    // 재생목록 큰 창: 아래 끝까지, 줄 높게
};


// 세로 스킨 1 (그림 p2, 기본): 카세트 데크 + 튜너 + 볼륨 노브
// 그림에 유튜브 링크 칸 · 재생목록이 없으므로, 유튜브 · 라디오 때는 카세트 자리에 화면을 겹쳐 보인다
window.SKINS.p2 = {
    name: '세로 스킨 1 · 카세트 데크',
    portrait: true,
    width: 941,
    height: 1740,
    fill: [0, 0, 941, 1740],
    dir: 'skins/p2/',
    imageModes: true,
    modeFont: 21,
    imageBands: true,
    keyGlow: false,
    version: { x: 400, y: 1706, w: 140, size: 14 },
    menuButton: [36, 26, 74, 62],     // ≡ : 메뉴
    eqButton: [822, 20, 82, 70],      // 톱니 : 이퀄라이저
    cones: [
        { img: 'coneL.png', x: 34, y: 1434, s: 256 },
        { img: 'coneR.png', x: 650, y: 1434, s: 256 }
    ],
    keys: {
        play: [150, 139, 85, 73],
        pause: [239, 139, 87, 73],
        stop: [329, 139, 88, 73],
        rec: [419, 139, 87, 73],
        prev: [510, 139, 83, 73],
        rew: [596, 139, 74, 73],
        ff: [673, 139, 73, 73],
        next: [750, 139, 75, 73],
        eject: [828, 139, 80, 73]
    },
    deckKeys: {
        rew: [75, 1020, 90, 44],
        stop: [174, 1020, 91, 44],
        play: [274, 1020, 91, 44],
        pause: [375, 1020, 90, 44],
        ff: [473, 1020, 91, 44]
    },
    power: [30, 132, 108, 86],
    powerOff: { img: 'powerOff.png', box: [26, 126, 116, 104] },
    modes: [
        { id: 'mp3', label: '내 음악 (MP3)', box: [37, 261, 158, 56] },
        { id: 'yt', label: 'YouTube 재생', box: [208, 261, 185, 56] },
        { id: 'radio', label: '라디오 (FM/AM)', box: [402, 261, 160, 56], ko: '라디오', tx: 472 },
        { id: 'folder', label: '폴더', box: [570, 261, 172, 56], ko: '폴더', tx: 645 },
        { id: 'list', label: '재생목록', box: [750, 261, 167, 56], ko: '재생목록', tx: 814 }
    ],
    bands2: {
        FM: [650, 1322, 100, 53],
        AM: [756, 1322, 96, 53]
    },
    dial: {
        box: [52, 1117, 845, 116], fm0: 172.0, fmStep: 32.439,                 // TUNER 칸을 없애고 눈금창을 늘린 그림 (tools/widen-dial-p2.py)
        amXs: [180.5, 254.7, 335.0, 407.9, 483.9, 566.0, 648.7, 729.0, 809.9]
    },
    freq: { box: [370, 1271, 235, 40] },
    tuneDown: [377, 1328, 81, 42],
    tuneUp: [517, 1328, 86, 42],
    tuningKnob: { img: 'knobT.png', x: 205, y: 1267, s: 110, zero: 0 },
    volumeKnob: { img: 'knobV.png', x: 364, y: 1458, s: 210 },
    reels: [
        { img: 'door-reel-l.png', x: 186.19, y: 835.46, s: 81.73 },
        { img: 'door-reel-r.png', x: 357.22, y: 835.46, s: 81.73 }
    ],
    // 꺼내기(EJECT): PC 스킨 1 과 같은 그림 · 같은 움직임 (문이 앞으로 눕고 테이프가 조금 내려온다). 값은 android/tools/make-door-p2.py 가 출력한다
    door: { art: true, back: [53, 728, 514.59, 280], box: [74.19, 735.57, 472.22, 263.35], tape: [107.49, 762.81, 405.62, 205.84], angle: 80, drop: 33.3, dropPow: 2.75, persp: 2258, edge: 9.41 },
    // 라디오: 카세트 자리에 방송 목록 (유튜브 줄은 표시창 아래에 늘 있다)
    screen: { box: [26, 720, 574, 356], modes: ['radio'], radioUp: 108 },
    yt: {
        input: [222, 601, 480, 80],       // 링크 칸(두 줄) 끝에 ✕ · 붙여넣기 · 링크 재생 (스킨 2 와 같은 꼴)
        lines: 2,
        clear: [702, 601, 60, 80],
        paste: [762, 601, 72, 80],
        play: [834, 601, 72, 80],
        joined: true,
        drawn: true,
        ytOnly: true,
        placeholder: 'YouTube 링크'
    },
    lcd: {
        box: [25, 342, 895, 224],
        big: true,
        bigTime: { x: 0, y: 0, size: 10, hide: true },
        lyrics: [694, 432, 90, 48],
        title: { x: 395, y: 386, w: 380, h: 38, size: 31 },
        artist: { x: 397, y: 430 },
        album: { x: 397, y: 457 },
        elapsed: { x: 42, y: 519 },
        total: { x: 606, y: 519 },
        progress: { x: 136, y: 526, w: 450, glow: true },
        shuffle: [688, 507, 64, 46],
        repeat: [764, 507, 64, 46],
        list: [838, 507, 64, 46]
    },
    spectrum: { box: [46, 384, 312, 112], bars: 16, barW: 15, gap: 4 },
    playlist: {
        box: [40, 884, 546, 184], row: 52, font: 24, dim: [26, 720, 574, 356], count: [54, 850]
    },
    plButtons: { boxes: [[-300, -300, 10, 10], [442, 842, 44, 36], [492, 842, 44, 36], [-300, -300, 10, 10], [-300, -300, 10, 10]] },
    vu: [
        { box: [622, 740, 283, 132], pivot: [145, 133], len: 100, min: -48, max: 54, hub: { img: 'hubL.png', x: 108, y: 111, w: 80, h: 19 } },
        { box: [623, 905, 283, 132], pivot: [145, 133], len: 100, min: -48, max: 54, hub: { img: 'hubR.png', x: 108, y: 111, w: 80, h: 19 } }
    ],
    panel: [26, 720, 889, 356],
    bigList: { box: [26, 720, 889, 990], row: 92, font: 34 }
};
