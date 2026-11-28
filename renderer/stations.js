// 라디오 방송국 목록
// freq: 다이얼 주파수 (FM 은 MHz, AM 은 kHz)
// src : 방송 주소를 얻는 방법
//       kbs:채널번호   mbc:채널   sbs:경로   → 들을 때마다 방송사에서 새 주소(토큰)를 받는다
//       url:주소       → 고정 주소 (m3u8, mp3, aac 모두 가능)
//       직접 인터넷 방송을 추가하려면 { freq: 100.1, name: '이름', src: 'url:https://...' } 처럼 넣으면 된다.

window.STATIONS = {

    FM: [
        { freq: 89.1, name: 'KBS 쿨FM', src: 'kbs:25' },
        { freq: 91.9, name: 'MBC FM4U', src: 'mbc:mfm' },
        { freq: 93.1, name: 'KBS 클래식FM', src: 'kbs:24' },
        { freq: 93.9, name: 'CBS 음악FM', src: 'url:https://aac.cbs.co.kr/cbs939/_definst_/cbs939.stream/playlist.m3u8' },
        { freq: 95.9, name: 'MBC 표준FM', src: 'mbc:sfm' },
        { freq: 97.3, name: 'KBS 1라디오', src: 'kbs:21' },
        { freq: 98.1, name: 'CBS 표준FM', src: 'url:https://aac.cbs.co.kr/cbs981/_definst_/cbs981.stream/playlist.m3u8' },
        { freq: 103.5, name: 'SBS 러브FM', src: 'sbs:lovepc/lovefm' },
        { freq: 104.5, name: 'EBS FM', src: 'url:https://ebsonair.ebs.co.kr/fmradiofamilypc/familypc1m/playlist.m3u8' },
        { freq: 106.1, name: 'KBS 해피FM', src: 'kbs:22' },
        { freq: 107.7, name: 'SBS 파워FM', src: 'sbs:powerpc/powerfm' }
    ],

    AM: [
        { freq: 603, name: 'KBS 해피FM (2라디오)', src: 'kbs:22' },
        { freq: 711, name: 'KBS 1라디오', src: 'kbs:21' },
        { freq: 900, name: 'MBC 표준FM', src: 'mbc:sfm' },
        { freq: 1134, name: 'KBS 한민족방송', src: 'kbs:26' }
    ]

};
