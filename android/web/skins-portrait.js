// 안드로이드 세로 화면 스킨
// 스킨 2 사진 조각을 세로로 다시 배치한 그림 (android/tools/make-portrait-skin.py 로 만듦)
// 좌표는 그 그림(1237 x 2600) 기준 [x, y, 너비, 높이]

window.SKINS.skin2p = {
    name: '세로 스킨',
    portrait: true,
    width: 1237,
    height: 2600,
    fill: [0, 0, 1237, 2600],
    dir: 'skins/skin2p/',
    version: { x: 298, y: 2055, w: 120, size: 20, left: true },
    jack: { x: 1138, y: 2061, r: 16 },
    cones: [
        { img: 'coneL.png', x: 272, y: 2182, s: 240 },
        { img: 'coneR.png', x: 769, y: 2185, s: 240 }
    ],
    // 재생 버튼줄: 유튜브 줄 아래 (1.2배)
    keys: {
        rec: [67, 897, 116, 74],
        play: [190, 897, 116, 74],
        pause: [314, 897, 116, 74],
        stop: [437, 897, 116, 74],
        prev: [561, 897, 118, 74],
        rew: [686, 897, 116, 74],
        ff: [809, 897, 116, 74],
        next: [933, 897, 116, 74],
        eject: [1057, 897, 116, 74]
    },
    power: [82, 47, 130, 43],
    powerLedOff: [91, 58, 18],
    // 모드 버튼: 볼륨 노브 왼쪽에 두 줄
    modes: [
        // 1줄: MP3 · YouTube · 스킨 변경 / 2줄: 라디오 · FM · AM (라디오와 FM/AM 을 붙여서)
        { id: 'mp3', label: 'MP3', icon: 'note', box: [62, 395, 270, 100], left: true },
        { id: 'yt', label: 'YouTube', icon: 'yt', box: [344, 395, 270, 100], left: true },
        { id: 'radio', label: '라디오', icon: 'radio', box: [62, 510, 270, 100], left: true },
        { id: 'skin', label: '스킨 변경', box: [626, 395, 270, 100] }
    ],
    bands: {
        FM: [344, 510, 130, 100],
        AM: [484, 510, 130, 100]
    },
    art: [79, 1022, 259, 252],
    volumeKnob: { img: 'knob.png', x: 1000, y: 421, s: 148 },
    yt: {
        input: [82, 770, 1003, 72],         // 넓고 높은 링크 칸 (손가락으로 누르기 쉽게)
        clear: [1099, 770, 60, 72],
        play: [451, 662, 213, 60],          // 링크 칸 위 줄 버튼 (1.5배)
        extract: [688, 662, 292, 60],
        settings: [1005, 662, 75, 60],
        placeholder: 'https://www.youtube.com/watch?v='
    },
    lcd: {
        box: [130, 140, 980, 210],
        big: true,
        bigTime: { x: 606, y: 172, size: 54 },
        title: { x: 607, y: 226, w: 380, h: 38, size: 32 },
        artist: { x: 609, y: 268 },
        album: { x: 609, y: 292 },
        elapsed: { x: 316, y: 320 },
        total: { x: 838, y: 320 },
        progress: { x: 382, y: 328, w: 438, glow: true },
        shuffle: [915, 310, 51, 36],
        repeat: [978, 310, 50, 36],
        list: [1040, 310, 52, 36]
    },
    spectrum: { box: [150, 182, 426, 130], bars: 24, barW: 14, gap: 4 },
    playlist: {
        box: [71, 1364, 1085, 626], row: 62, font: 30, dim: [65, 1318, 1109, 680], count: [171, 1327],
        scroll: { track: [1158, 1370, 9, 622] }
    },
    plButtons: { boxes: [[981, 1324, 35, 33], [1027, 1324, 37, 33], [1077, 1324, 37, 33], [1124, 1324, 38, 33]] },
    vu: [
        { box: [399, 1083, 342, 140], pivot: [171, 140], len: 140, min: -51, max: 58, hub: { img: 'hubL.png', x: 128, y: 110, w: 88, h: 32 } },
        { box: [785, 1083, 342, 140], pivot: [171, 140], len: 140, min: -51, max: 58, hub: { img: 'hubR.png', x: 128, y: 110, w: 88, h: 32 } }
    ],
    panel: [65, 1318, 1109, 680]
};
