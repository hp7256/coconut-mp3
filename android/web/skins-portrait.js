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
    version: { x: 298, y: 2540, w: 120, size: 20, left: true },
    jack: { x: 1138, y: 2546, r: 16 },
    cones: [
        { img: 'coneL.png', x: 272, y: 2187, s: 240 },
        { img: 'coneR.png', x: 769, y: 2190, s: 240 }
    ],
    keys: {
        rec: [244, 34, 97, 62],
        play: [347, 34, 97, 62],
        pause: [450, 34, 97, 62],
        stop: [553, 34, 97, 62],
        prev: [656, 34, 98, 62],
        rew: [760, 34, 97, 62],
        ff: [863, 34, 97, 62],
        next: [966, 34, 97, 62],
        eject: [1069, 34, 97, 62]
    },
    power: [82, 47, 130, 43],
    powerLedOff: [91, 58, 18],
    // 모드 버튼: 볼륨 노브 왼쪽에 두 줄
    modes: [
        { id: 'mp3', label: 'MP3', icon: 'note', box: [62, 405, 270, 56], left: true },
        { id: 'yt', label: 'YouTube', icon: 'yt', box: [344, 405, 270, 56], left: true },
        { id: 'radio', label: '라디오', icon: 'radio', box: [626, 405, 270, 56], left: true },
        { id: 'skin', label: '스킨 변경', box: [626, 475, 270, 56] }
    ],
    bands: {
        FM: [344, 475, 130, 56],
        AM: [484, 475, 130, 56]
    },
    art: [79, 812, 259, 252],
    volumeKnob: { img: 'knob.png', x: 1000, y: 421, s: 148 },
    yt: {
        input: [288, 661, 840, 28],
        clear: [1130, 660, 30, 30],
        play: [415, 729, 142, 40],
        extract: [573, 729, 195, 40],
        settings: [784, 729, 50, 40],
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
        box: [71, 1154, 1085, 926], row: 62, font: 30, dim: [65, 1108, 1109, 980], count: [171, 1117],
        scroll: { track: [1158, 1160, 9, 914] }
    },
    plButtons: { boxes: [[981, 1114, 35, 33], [1027, 1114, 37, 33], [1077, 1114, 37, 33], [1124, 1114, 38, 33]] },
    vu: [
        { box: [399, 873, 342, 140], pivot: [171, 140], len: 140, min: -51, max: 58, hub: { img: 'hubL.png', x: 128, y: 110, w: 88, h: 32 } },
        { box: [785, 873, 342, 140], pivot: [171, 140], len: 140, min: -51, max: 58, hub: { img: 'hubR.png', x: 128, y: 110, w: 88, h: 32 } }
    ],
    panel: [65, 1108, 1109, 980]
};
