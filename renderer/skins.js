// 스킨 좌표표: 스킨 이미지(원본 픽셀) 기준 위치
// [x, y, 너비, 높이]

window.SKINS = {

    skin1: {
        name: '스킨 1 · 라디오 붐박스',
        width: 1618,
        height: 972,
        fill: [6, 0, 1603, 961],          // 최대화 때 화면에 꽉 채울 몸체 영역
        dir: 'skins/skin1/',
        badge: { x: 1400, y: 63, w: 147, h: 42 },
        version: { x: 1392, y: 164, w: 151, size: 12, right: true },     // DOUBLE DECK · MP3 아랫줄 버전 표시
        jack: { x: 811, y: 842, r: 15, icon: [798, 785, 28, 26] },     // 헤드폰 단자 (구멍 중심, 반지름)     // cocoNut MP3 아래 버전 표시
        cones: [
            { img: 'coneL.png', x: 103, y: 542, s: 224 },
            { img: 'coneR.png', x: 1292, y: 539, s: 224 }
        ],
        keys: {
            // 스킨 2 와 같은 순서 · 같은 모양 (위 기호, 아래 영문)
            // 순서: PLAY PAUSE STOP REC PREV REW FF NEXT EJECT (안드로이드와 같게)
            play: [78, 122, 126, 44],
            pause: [213, 122, 126, 44],
            stop: [348, 122, 126, 44],
            rec: [482, 122, 126, 44],
            prev: [617, 122, 126, 44],                  // 이전 곡
            rew: [752, 122, 126, 44],
            ff: [887, 122, 125, 44],
            next: [1021, 122, 126, 44],                 // 다음 곡
            eject: [1156, 122, 126, 44]
        },
        // 왼쪽 버튼 칸: 비슷한 크기 6칸 (전원 · 스킨 변경 / MP3 · YouTube / 라디오 · FM+AM 위아래)
        modePanel: [28, 192, 216, 240],
        powerButton: [47, 202, 84, 68],
        powerLed: [53, 208],
        modes: [
            { id: 'mp3', label: 'MP3', icon: 'note', box: [47, 278, 84, 68], sq: true },
            { id: 'yt', label: 'YouTube', icon: 'yt', box: [141, 278, 84, 68], sq: true },
            { id: 'radio', label: '라디오', icon: 'radio', box: [47, 354, 84, 68], sq: true },
            { id: 'skin', label: '스킨 변경', icon: 'skin', box: [141, 202, 84, 68], sq: true }
        ],
        bands: {
            FM: [141, 354, 84, 30],
            AM: [141, 392, 84, 30]
        },
        dial: { box: [333, 208, 901, 132], fm0: 462.84, fmStep: 34.367, ox: 310, k: 0.9044 },
        // 노브 중심은 스킨 그림의 노브 홈(둥근 테)으로 잰 자리 (1469.3, 274.3) · (1329.4, 274.3)
        tuningKnob: { img: 'knob.png', x: 1419.3, y: 224.3, s: 100, mark: true, ring: 'ring.png', ringS: 148 },
        volumeKnob: { img: 'knob.png', x: 1279.4, y: 224.3, s: 100, mark: true, ring: 'ring.png', ringS: 148 },   // 튜닝 노브와 같은 크기
        volumeLabel: { x: 1278, y: 349, w: 100 },
        tuningLabel: { x: 1418, y: 349, w: 100 },
        winButtons: { min: [1288, 70, 28, 28], max: [1322, 70, 28, 28], close: [1356, 70, 28, 28] },
        tuneUp: [1539, 236, 50, 36],      // 튜닝 노브 옆 ▲
        tuneDown: [1539, 278, 50, 36],    // 튜닝 노브 옆 ▼
        yt: {
            input: [470, 383, 477, 28],
            clear: [950, 382, 28, 30],
            field: [437, 380, 547, 34],         // 링크 상자 전체 (둥근 사각으로 다시 그림)
            fieldBack: '#232323',
            play: [1003, 379, 109, 36],
            extract: [1129, 379, 155, 36],
            settings: [1306, 380, 34, 34],
            placeholder: 'YouTube · 사운드클라우드 등 링크를 붙여 넣으세요. (예: https://www.youtube.com/watch?v=...)'
        },
        lcd: {
            box: [406, 442, 808, 72],
            title: { x: 594, y: 447, w: 404, h: 38, size: 21, note: true },
            lyrics: [1006, 453, 50, 28],
            // 스킨 2 처럼 진행바 양옆에 현재 시간 · 전체 시간
            elapsed: { x: 416, y: 486, size: 17 },
            total: { x: 1120, y: 486, w: 86, size: 17 },
            progress: { x: 486, y: 493, w: 620 },
            repeat: [1066, 450, 40, 34],
            shuffle: [1114, 450, 40, 34],
            list: [1162, 450, 40, 34]
        },
        spectrum: { box: [447, 452, 110, 30], bars: 9, barW: 10, gap: 2, small: true },
        // 꺼내기(EJECT): 데크 칸(back) 안에 테이프(tape)가 서 있고, 은색 문(box)이 아래 경첩을 축으로 앞으로 눕는다 (angle = 다 열린 각도).
        // 문이 열릴수록 테이프는 drop px 까지 내려온다. box · tape · reels 는 닫혔을 때 자리.
        // 그림은 모두 큰 참고 그림(tools/deck-open-ref.png)에서 뽑은 것. 문이 57.79도일 때 그 그림과 똑같이 겹친다.
        // persp · edge · tape · 릴 자리는 tools/make-door-ref.py 가 계산해 알려 주는 값 (스킨 그림의 닫힌 모습도 거기서 그린다)
        door: { art: true, back: [440, 528, 340, 185], box: [454, 533, 312, 174], tape: [476, 551, 268, 136], angle: 80, drop: 22, dropPow: 2.75, persp: 1492, edge: 6.22 },
        reels: [
            { img: 'door-reel-l.png', x: 528, y: 599, s: 54 },
            { img: 'door-reel-r.png', x: 641, y: 599, s: 54 }
        ],
        playlist: {
            // DECK B 를 22px 좁혀 왼쪽 카세트 데크와 스피커 사이 간격을 맞춤 (2026-12-13)
            box: [825, 573, 306, 118], row: 30, font: 15, dim: [820, 566, 340, 130],
            // 그림에 그려진 스크롤바 (▲, 막대 길, ▼)
            scroll: { up: [1138, 572, 18, 17], track: [1139, 590, 16, 82], down: [1138, 671, 18, 14] }
        },
        plButtons: { x: 1006, y: 533, w: 28, h: 26, step: 32 },     // 전체 삭제 · 추가 · 삭제 · 폴더 · 크게 보기
        vu: [
            { box: [460, 738, 296, 120], pivot: [150, 120], len: 108, min: -48, max: 56, hub: { img: 'hubL.png', x: 122, y: 104, w: 58, h: 20 } },
            { box: [860, 738, 296, 120], pivot: [150, 120], len: 108, min: -48, max: 56, hub: { img: 'hubR.png', x: 122, y: 104, w: 58, h: 20 } }
        ],
        panel: [420, 528, 780, 340]
    },

    skin2: {
        name: '스킨 2 · MP3 & YouTube',
        width: 1562,
        height: 1007,
        version: { x: 288, y: 862, w: 90, size: 13, left: true },
        jack: { x: 1463, y: 852, r: 16 },                                     // 헤드폰 단자   // cocoNut MP3 오른쪽 버전 표시
        fill: [27, 22, 1508, 918],        // 최대화 때 화면에 꽉 채울 몸체 영역
        dir: 'skins/skin2/',
        cones: [
            { img: 'coneL.png', x: 106, y: 485, s: 240 },
            { img: 'coneR.png', x: 1220, y: 485, s: 240 }
        ],
        keys: {
            // 순서: PLAY PAUSE STOP REC PREV REW FF NEXT EJECT (안드로이드와 같게)
            play: [244, 34, 97, 62],
            pause: [347, 34, 97, 62],
            stop: [450, 34, 97, 62],
            rec: [553, 34, 97, 62],
            prev: [656, 34, 98, 62],                    // 이전 곡
            rew: [760, 34, 97, 62],
            ff: [863, 34, 97, 62],
            next: [966, 34, 97, 62],                    // 다음 곡
            eject: [1069, 34, 97, 62]
        },
        power: [82, 47, 130, 43],
        powerLedOff: [91, 58, 18],
        modes: [
            // 두 스킨 같은 순서: MP3 → YouTube → 라디오 → FM/AM → 스킨 변경
            // (폴더 가져오기 · 재생목록은 재생목록 칸 위 버튼으로)
            // 스킨 1 처럼 비슷한 크기 칸 (MP3 · YouTube / 라디오 · FM+AM / 스킨 변경)
            { id: 'mp3', label: 'MP3', icon: 'note', box: [67, 156, 90, 86], sq: true },
            { id: 'yt', label: 'YouTube', icon: 'yt', box: [166, 156, 90, 86], sq: true },
            { id: 'radio', label: '라디오', icon: 'radio', box: [67, 250, 90, 86], sq: true },
            { id: 'skin', label: '스킨 변경', icon: 'skin', box: [67, 344, 189, 50] }
        ],
        art: [406, 441, 270, 263],          // 앨범 사진 칸: 검은 테두리까지 덮는다 (더블클릭해서 사진 바꾸기)
        artImg: 'album.jpg',                // 기본 사진 (스킨 그림의 앨범 자리를 덮음)
        bands: {
            FM: [166, 250, 90, 39],
            AM: [166, 297, 90, 39]
        },
        // 볼륨 · 튜닝 노브: 같은 크기로 한 줄 (표시창을 130 줄여서 자리를 만듦)
        volumeKnob: { img: 'knob.png', x: 1196.5, y: 176.5, s: 111, ring: 'ring.png', ringS: 200 },
        tuningKnob: { img: 'knob.png', x: 1368.5, y: 176.5, s: 111, ring: 'ring.png', ringS: 200 },
        winButtons: { min: [1185, 33, 20, 20], max: [1185, 56, 20, 20], close: [1185, 79, 20, 20] },
        yt: {
            input: [488, 381, 425, 28],
            clear: [916, 380, 30, 30],
            field: [453, 378, 486, 34],         // 링크 상자 전체 (둥근 사각으로 다시 그림)
            fieldBack: '#1d1d1d',
            play: [962, 375, 142, 40],
            extract: [1120, 375, 195, 40],
            settings: [1331, 375, 50, 40],
            placeholder: 'https://www.youtube.com/watch?v='
        },
        lcd: {
            box: [292, 140, 850, 210],
            big: true,
            lyrics: [316, 314, 58, 28],
            bigTime: { x: 768, y: 175, size: 48 },
            title: { x: 769, y: 228, w: 250, h: 30, size: 24 },
            artist: { x: 771, y: 263 },
            album: { x: 771, y: 287 },
            elapsed: { x: 478, y: 320 },
            total: { x: 870, y: 320 },
            progress: { x: 544, y: 328, w: 308, glow: true },
            shuffle: [947, 310, 51, 36],
            repeat: [1010, 310, 50, 36],
            list: [1072, 310, 52, 36]
        },
        spectrum: { box: [312, 182, 426, 130], bars: 24, barW: 14, gap: 4 },
        playlist: {
            box: [702, 492, 442, 200], row: 37, font: 17, dim: [696, 446, 466, 254], count: [802, 455],
            scroll: { track: [1146, 498, 9, 188] }       // 그림에 그려진 가는 스크롤바
        },
        plButtons: { boxes: [[922, 452, 37, 33], [969, 452, 35, 33], [1015, 452, 37, 33], [1065, 452, 37, 33], [1112, 452, 38, 33]] },
        vu: [
            { box: [420, 742, 342, 140], pivot: [171, 140], len: 140, min: -51, max: 58, hub: { img: 'hubL.png', x: 128, y: 110, w: 88, h: 32 } },
            { box: [806, 742, 342, 140], pivot: [171, 140], len: 140, min: -51, max: 58, hub: { img: 'hubR.png', x: 128, y: 110, w: 88, h: 32 } }
        ],
        panel: [410, 444, 754, 448]
    }

};
