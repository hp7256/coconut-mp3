// ---------------------------------------------------------------
// cocoNut 광고 등록
//   cocoNut MP3 의 곡 사이 광고 목록(저장소 main 의 ads/)을 고치는 주인 전용 프로그램
//   광고 추가 · 고치기 · 끄기 · 지우기, 미리 듣기, GitHub 에 저장하기
// ---------------------------------------------------------------

const { app } = require('electron');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { setupAdsAdmin, openAdsAdmin } = require('./ads-admin');

const REPO = 'hp7256/coconut-mp3';


// ffmpeg.exe 찾기: exe 옆 bin 폴더 → exe 안에 묶인 bin → 개발 폴더 bin → PATH
function binPath(name) {

    const exe = process.platform === 'win32' ? name + '.exe' : name;
    const beside = path.join(process.env.PORTABLE_EXECUTABLE_DIR || path.dirname(process.execPath), 'bin', exe);
    const packed = path.join(process.resourcesPath || '', 'bin', exe);
    const dev = path.join(__dirname, 'bin', exe);

    for (const p of [beside, packed, dev]) {

        if (fs.existsSync(p)) {

            return p;

        }

    }

    return exe;

}


function localUrl(file) {

    return pathToFileURL(file).href;

}


app.setPath('userData', path.join(app.getPath('appData'), 'cocoNut Ad Manager'));

// 하나만 켜지도록
if (!app.requestSingleInstanceLock()) {

    app.quit();

} else {

    app.on('second-instance', () => openAdsAdmin());

    app.whenReady().then(() => {

        setupAdsAdmin({ repo: REPO, binPath: binPath, localUrl: localUrl });
        openAdsAdmin();

    });

    app.on('window-all-closed', () => app.quit());

}
