// cocoNut MP3 - 메인 프로세스
// 창 만들기, 파일/폴더 열기, 설정 저장, 유튜브(yt-dlp) 처리를 맡는다.

const { app, BrowserWindow, ipcMain, dialog, screen, Menu, protocol, net, shell, session, clipboard } = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const { pathToFileURL } = require('url');
const { Readable } = require('stream');
const os = require('os');
const lyrics = require('./lyrics');

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';

const SKINS = {
    skin1: { width: 1618, height: 972 },
    skin2: { width: 1562, height: 1007 }
};

let win = null;
let settings = null;
let dragTimer = null;
let ytWin = null;
let radioProc = null;


// ---------------------------------------------------------------
// 설정 파일 (재생목록, 스킨, 볼륨, EQ)
// ---------------------------------------------------------------

function settingsPath() {

    return path.join(app.getPath('userData'), 'settings.json');

}


function loadSettings() {

    try {

        return JSON.parse(fs.readFileSync(settingsPath(), 'utf8'));

    } catch (e) {

        return { skin: 'skin1', scale: 0 };

    }

}


function saveSettings(data) {

    settings = Object.assign({}, settings, data);

    fs.mkdirSync(path.dirname(settingsPath()), { recursive: true });
    fs.writeFileSync(settingsPath(), JSON.stringify(settings, null, 4), 'utf8');

}


// ---------------------------------------------------------------
// 외부 프로그램 위치 (yt-dlp.exe, ffmpeg.exe)
// 개발 중: ./bin,  exe 로 묶은 뒤: resources/bin
// ---------------------------------------------------------------

function binPath(name) {

    const exe = process.platform === 'win32' ? name + '.exe' : name;

    // 찾는 순서: exe 옆 bin 폴더 → exe 안에 묶인 bin → 개발 폴더 bin → PATH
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


// ---------------------------------------------------------------
// 창 만들기: 테두리 없는 투명 창, 스킨 비율 고정
// ---------------------------------------------------------------

// 화면(작업 표시줄 뺀 영역)에 꽉 차는 배율
function maxScale(skin, area) {

    const base = SKINS[skin] || SKINS.skin1;

    return Math.min(area.width / base.width, area.height / base.height);

}


function isMaximized() {

    // 처음 실행은 최대 크기 (설정에 false 가 저장된 경우만 보통 크기)
    return settings.maximized !== false;

}


function fitSize(skin) {

    const base = SKINS[skin] || SKINS.skin1;
    const area = screen.getPrimaryDisplay().workAreaSize;
    let scale = settings.scale || 0;

    if (isMaximized()) {

        scale = maxScale(skin, area);

    } else if (!scale) {

        scale = Math.min(1, (area.width * 0.85) / base.width, (area.height * 0.85) / base.height);

    }

    return {
        width: Math.round(base.width * scale),
        height: Math.round(base.height * scale)
    };

}


// 지금 모니터의 가운데에 주어진 배율로 놓기
function placeWindow(scale) {

    const b = SKINS[settings.skin] || SKINS.skin1;
    const wa = screen.getDisplayMatching(win.getBounds()).workArea;
    const w = Math.round(b.width * scale);
    const h = Math.round(b.height * scale);

    win.setBounds({ x: Math.round(wa.x + (wa.width - w) / 2), y: Math.round(wa.y + (wa.height - h) / 2), width: w, height: h });

}


// 최대화: 작업 표시줄을 뺀 화면 전체를 채운다 (가로세로 비율은 풀어서 가로로도 꽉 차게)
function placeFull() {

    const wa = screen.getDisplayMatching(win.getBounds()).workArea;

    win.setAspectRatio(0);
    win.setBounds({ x: wa.x, y: wa.y, width: wa.width, height: wa.height });

}


// 최대화 ↔ 원래 크기
function toggleMaximize() {

    const wa = screen.getDisplayMatching(win.getBounds()).workArea;

    if (isMaximized()) {

        const b = SKINS[settings.skin] || SKINS.skin1;
        const scale = settings.scale || Math.min(1, (wa.width * 0.85) / b.width, (wa.height * 0.85) / b.height);

        saveSettings({ maximized: false });
        win.setAspectRatio(b.width / b.height);
        placeWindow(scale);

    } else {

        saveSettings({ maximized: true });
        placeFull();

    }

}


// ---------------------------------------------------------------
// 시작 화면 (스플래시): 10가지 디자인 중 하나를 무작위로, 약 2.5초
// 클릭하면 바로 넘어간다
// ---------------------------------------------------------------

function showSplash() {

    const t = 1 + Math.floor(Math.random() * 10);
    const splash = new BrowserWindow({
        width: 660,
        height: 360,
        frame: false,
        transparent: true,
        resizable: false,
        alwaysOnTop: true,
        skipTaskbar: true,
        hasShadow: false,
        backgroundColor: '#00000000',
        center: true,
        show: false,
        webPreferences: { contextIsolation: true, nodeIntegration: false }
    });

    let ready = false;
    let timeUp = false;
    let done = false;

    function finish() {

        if (done) {

            return;

        }

        done = true;

        if (!splash.isDestroyed()) {

            splash.close();

        }

        if (win && !win.isDestroyed()) {

            win.show();

        }

    }

    function check() {

        if (ready && timeUp) {

            finish();

        }

    }

    splash.loadFile(path.join(__dirname, 'renderer', 'splash', 'splash.html'), { query: { t: String(t), v: showVersion(app.getVersion()) } });
    splash.once('ready-to-show', () => splash.show());

    // 클릭하면 건너뛰기
    splash.webContents.on('before-input-event', () => {

        timeUp = true;
        check();

    });
    splash.on('closed', () => {

        timeUp = true;
        check();

        if (!done && ready) {

            finish();

        }

    });

    win.once('ready-to-show', () => {

        ready = true;
        check();

    });

    setTimeout(() => {

        timeUp = true;
        check();

    }, 2600);

    // 만일을 위해: 8초가 지나면 무조건 붐박스를 보여 준다
    setTimeout(finish, 8000);

}


function createWindow() {

    const size = fitSize(settings.skin);

    win = new BrowserWindow({
        width: size.width,
        height: size.height,
        frame: false,
        transparent: true,
        resizable: true,
        hasShadow: false,
        backgroundColor: '#00000000',
        title: 'cocoNut MP3',
        icon: path.join(__dirname, 'renderer', 'icon.png'),
        show: false,
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false
        }
    });

    const base = SKINS[settings.skin] || SKINS.skin1;

    win.setAspectRatio(base.width / base.height);
    win.loadFile(path.join(__dirname, 'renderer', 'index.html'));

    // 시작 화면을 보여 주고, 붐박스 준비가 끝나면 바꿔 보여 준다
    showSplash();

    // 붐박스 창을 닫으면 유튜브 창까지 모두 끝낸다
    win.on('closed', () => {

        stopRadio();
        app.quit();

    });

    if (isMaximized()) {

        placeFull();

    }

    // 테두리를 끌어 크기를 바꾸면 '보통 크기' 로 기억
    win.on('resized', () => {

        const b = SKINS[settings.skin] || SKINS.skin1;
        const [w] = win.getContentSize();

        if (!isMaximized()) {

            saveSettings({ scale: w / b.width });

        }

    });

}


// ---------------------------------------------------------------
// 소리를 Web Audio 로 분석할 수 있게 중계하는 프로토콜
// proxy://stream/?u=<인터넷 주소>   (유튜브, 인터넷 라디오)
// proxy://file/?p=<내 PC 파일 경로> (MP3)
// ---------------------------------------------------------------

protocol.registerSchemesAsPrivileged([
    {
        scheme: 'proxy',
        privileges: { standard: true, secure: true, stream: true, supportFetchAPI: true, corsEnabled: true }
    }
]);


function registerYtProtocol() {

    protocol.handle('proxy', async (request) => {

        const url = new URL(request.url);

        if (url.hostname === 'radio') {

            return radioResponse(url.searchParams.get('id') || '');

        }

        if (url.hostname === 'ytpipe') {

            return ytPipeResponse(url.searchParams.get('u') || '');

        }

        // 내 PC 파일: 구간(Range) 요청을 직접 처리해야 진행바로 옮겨 듣기가 된다
        if (url.hostname === 'file') {

            return fileResponse(url.searchParams.get('p') || '', request.headers.get('range'));

        }

        let target = url.searchParams.get('u');
        let headers = {};

        if (url.searchParams.get('h')) {

            try {

                headers = JSON.parse(url.searchParams.get('h'));

            } catch (e) {

                headers = {};

            }

        }

        if (request.headers.get('range')) {

            headers.Range = request.headers.get('range');

        }

        let res;

        try {

            res = await net.fetch(target, { headers: headers });

        } catch (e) {

            if (url.hostname === 'stream') {

                writeLog('유튜브 소리 주소 열기 실패: ' + e.message);

                if (url.searchParams.get('l')) {

                    return ytPipeResponse(url.searchParams.get('l'));

                }

            }

            return new Response('', { status: 502 });

        }

        // 유튜브가 주소를 막으면(403 등) 예비 방식으로 바로 바꿔 흘려 준다
        if (url.hostname === 'stream' && res.status >= 400) {

            writeLog('유튜브 소리 주소 응답 ' + res.status + ' (예비 방식으로 다시 시도)');

            if (url.searchParams.get('l')) {

                return ytPipeResponse(url.searchParams.get('l'));

            }

        }

        const out = new Headers(res.headers);

        out.set('Access-Control-Allow-Origin', '*');

        return new Response(res.body, { status: res.status, headers: out });

    });

}


// 내 PC 파일을 구간 단위로 돌려준다 (206 Partial Content)
function fileResponse(file, range) {

    let size = 0;

    try {

        size = fs.statSync(file).size;

    } catch (e) {

        return new Response('', { status: 404 });

    }

    const ext = path.extname(file).toLowerCase();
    const types = { '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.flac': 'audio/flac', '.webm': 'audio/webm' };
    const head = {
        'Content-Type': types[ext] || 'application/octet-stream',
        'Accept-Ranges': 'bytes',
        'Access-Control-Allow-Origin': '*'
    };
    const m = range ? range.match(/bytes=(\d*)-(\d*)/) : null;

    if (!m || size === 0) {

        head['Content-Length'] = String(size);

        return new Response(Readable.toWeb(fs.createReadStream(file)), { status: 200, headers: head });

    }

    let start = m[1] === '' ? Math.max(0, size - parseInt(m[2], 10)) : parseInt(m[1], 10);
    let end = m[1] !== '' && m[2] !== '' ? parseInt(m[2], 10) : size - 1;

    end = Math.min(end, size - 1);

    if (start > end || start >= size) {

        head['Content-Range'] = 'bytes */' + size;

        return new Response('', { status: 416, headers: head });

    }

    head['Content-Range'] = 'bytes ' + start + '-' + end + '/' + size;
    head['Content-Length'] = String(end - start + 1);

    return new Response(Readable.toWeb(fs.createReadStream(file, { start: start, end: end })), { status: 206, headers: head });

}


// ---------------------------------------------------------------
// 라디오: 방송사 서버에서 그때그때 새 주소(토큰)를 받아
// ffmpeg 로 MP3 스트림으로 바꿔 화면에 흘려 준다
// id 예) kbs:25  mbc:mfm  sbs:powerpc/powerfm  url:https://...
// ---------------------------------------------------------------

async function fetchText(url, referer) {

    const res = await net.fetch(url, { headers: { 'User-Agent': UA, 'Referer': referer } });

    if (!res.ok) {

        throw new Error('HTTP ' + res.status);

    }

    return (await res.text()).trim();

}


async function resolveRadio(id) {

    const i = id.indexOf(':');
    const kind = id.slice(0, i);
    const key = id.slice(i + 1);

    if (kind === 'kbs') {

        const text = await fetchText('https://cfpwwwapi.kbs.co.kr/api/v1/landing/live/channel_code/' + key, 'https://onair.kbs.co.kr/');
        const json = JSON.parse(text);
        const items = json.channel_item || [];
        const item = items.find((x) => x.media_type === 'radio') || items[0];

        if (!item || !item.service_url) {

            throw new Error('KBS 주소 없음');

        }

        return item.service_url;

    } else if (kind === 'mbc') {

        return fetchText('https://sminiplay.imbc.com/aacplay.ashx?agent=webapp&channel=' + key, 'https://mini.imbc.com/');

    } else if (kind === 'sbs') {

        return fetchText('https://apis.sbs.co.kr/play-api/1.0/livestream/' + key + '?protocol=hls&ssl=Y', 'https://www.sbs.co.kr/');

    } else {

        return key;

    }

}


function stopRadio() {

    if (radioProc) {

        try {

            radioProc.kill();

        } catch (e) {

            // 이미 끝난 경우

        }

        radioProc = null;

    }

    stopYtPipe();

}


// ---------------------------------------------------------------
// 유튜브 예비 방식: 주소를 직접 못 열면 yt-dlp 가 내려받는 소리를
// ffmpeg 로 MP3 로 바꿔 그대로 흘려 준다 (되감기는 안 됨)
// ---------------------------------------------------------------

let ytPipeProcs = [];


function stopYtPipe() {

    ytPipeProcs.forEach((p) => {

        try {

            p.kill();

        } catch (e) {

            // 이미 끝난 경우

        }

    });

    ytPipeProcs = [];

}


// 예비 방식으로 받은 소리는 임시 파일로도 저장해 둔다.
// 다 받으면 화면이 그 파일로 바꿔 틀어서 진행바 · 되감기 · 빨리감기가 된다.
const ytCache = {};             // 링크 → 다 받은 임시 파일


function ytCacheDir() {

    const dir = path.join(os.tmpdir(), 'coconut-mp3-cache');

    fs.mkdirSync(dir, { recursive: true });

    return dir;

}


// ---------------------------------------------------------------
// 다음 곡 · 이전 곡 소리를 미리 통째로 받아 두기
// 받아 두면 누르는 순간 내 PC 파일처럼 바로 나온다 (403 · 예비 방식도 피함)
// 한 번에 하나씩만 받는다 (여러 개를 함께 받으면 서로 느려짐)
// ---------------------------------------------------------------

const ytPrefetchQueue = [];
const ytPrefetchBusy = {};          // 링크 → 받기 끝나면 풀리는 약속(Promise)
let ytPrefetchRunning = false;
let ytPrefetchNow = null;           // 지금 미리 받는 중인 일 { p, link, t0, base, stopped }


// yt-dlp.exe 는 안에서 프로그램을 하나 더 띄우므로 윈도우에서는 통째로 끈다
function killTree(p) {

    try {

        if (process.platform === 'win32' && p.pid) {

            spawn('taskkill', ['/pid', String(p.pid), '/T', '/F'], { windowsHide: true });

        } else {

            p.kill();

        }

    } catch (e) {

        // 이미 끝났으면 그대로
    }

}


// 사용자가 곡을 틀면 다른 곡 미리 받기는 멈춘다 (yt-dlp 두 개가 같이 돌면 둘 다 느려진다)
// keep 링크는 멈추지 않는다. 멈춘 곡은 재생이 자리 잡은 뒤 다시 미리 받는다.
function stopYtPrefetch(keep) {

    ytPrefetchQueue.length = 0;

    const j = ytPrefetchNow;

    if (!j || j.link === keep || j.stopped) {

        return;

    }

    j.stopped = true;
    killTree(j.p);

}


function ytPrefetch(link) {

    if (!link || (ytCache[link] && fs.existsSync(ytCache[link])) || ytPrefetchBusy[link] || ytPrefetchQueue.includes(link)) {

        return;

    }

    ytPrefetchQueue.push(link);
    runYtPrefetch();

}


function runYtPrefetch() {

    if (ytPrefetchRunning || ytPrefetchQueue.length === 0) {

        return;

    }

    const link = ytPrefetchQueue.shift();

    if (ytCache[link] && fs.existsSync(ytCache[link])) {

        runYtPrefetch();
        return;

    }

    ytPrefetchRunning = true;

    let release = null;

    ytPrefetchBusy[link] = new Promise((r) => {

        release = r;

    });

    const t0 = Date.now();
    const base = path.join(ytCacheDir(), 'pf-' + Date.now());
    const p = ytSpawn(['-f', 'bestaudio[ext=m4a]/bestaudio[ext=webm]/bestaudio/best', '--no-playlist', '--no-part', '-q', '--no-warnings',
        '-o', base + '.%(ext)s', '--print', 'after_move:filepath', link], false);
    let out = '';
    let err = '';

    p.stdout.on('data', (d) => {

        out += d;

    });

    p.stderr.on('data', (d) => {

        err += d.toString();

    });

    const job = { p: p, link: link, t0: t0, base: base, stopped: false };

    ytPrefetchNow = job;

    const done = () => {

        if (ytPrefetchNow === job) {

            ytPrefetchNow = null;

        }

        delete ytPrefetchBusy[link];
        release();
        ytPrefetchRunning = false;
        runYtPrefetch();

    };

    p.on('error', done);

    p.on('close', (code) => {

        const file = out.trim().split(/\r?\n/).pop();

        // 사용자가 다른 곡을 틀어서 멈춘 것: 받다 만 파일은 지운다
        if (job.stopped) {

            writeLog('유튜브 미리 받기 멈춤 (다른 곡 재생) ' + (Date.now() - t0) + 'ms : ' + link);

            try {

                const dir = path.dirname(base);
                const pre = path.basename(base);

                for (const n of fs.readdirSync(dir)) {

                    if (n.indexOf(pre) === 0) {

                        fs.unlinkSync(path.join(dir, n));

                    }

                }

            } catch (e) {

                // 지우지 못하면 다음에 정리
            }

            done();

            return;

        }

        if (code === 0 && file && fs.existsSync(file)) {

            ytCache[link] = file;
            writeLog('유튜브 미리 받음 ' + (Date.now() - t0) + 'ms : ' + link);

        } else {

            writeLog('유튜브 미리 받기 실패 (' + code + ') ' + err.trim().slice(-200) + ' : ' + link);

        }

        done();

    });

}


function ytPipeResponse(link) {

    stopRadio();
    stopYtPrefetch(null);

    writeLog('유튜브 예비 방식으로 재생: ' + link);

    const y = ytSpawn(['-f', 'bestaudio/best', '--no-playlist', '--no-part', '-q', '-o', '-', link], false, true);
    const f = spawn(binPath('ffmpeg'), ['-hide_banner', '-loglevel', 'error', '-i', 'pipe:0', '-vn', '-c:a', 'libmp3lame', '-b:a', '192k', '-f', 'mp3', 'pipe:1'], { windowsHide: true });
    const part = path.join(ytCacheDir(), 'yt-' + Date.now() + '.part');
    const file = fs.createWriteStream(part);
    let head = null;
    let err = '';
    let fed = true;

    // 받는 속도는 재생 속도와 상관없이 끝까지 (임시 파일을 빨리 채우기 위해)
    y.stdout.on('data', (d) => {

        if (!head) {

            head = d.subarray(0, 12);

        }

        file.write(d);

        if (fed) {

            f.stdin.write(d);

        }

    });

    y.stdout.on('end', () => {

        file.end();

        if (fed) {

            f.stdin.end();

        }

    });

    y.stderr.on('data', (d) => {

        err += d.toString();

    });

    f.stdin.on('error', () => {

        // 화면이 듣기를 멈추면 생기는 오류 (무시)
        fed = false;

    });

    y.on('error', () => writeLog('yt-dlp 를 찾을 수 없습니다 (bin 폴더 확인)'));
    f.on('error', () => writeLog('ffmpeg 를 찾을 수 없습니다 (bin 폴더 확인)'));

    y.on('close', (code) => {

        if (code && err) {

            writeLog('유튜브 예비 방식 오류:\n' + err.slice(-1500));

        }

        file.on('close', () => {

            if (code !== 0 || !head) {

                fs.rm(part, () => {});

                return;

            }

            const ready = (done) => {

                ytCache[link] = done;

                if (win && !win.isDestroyed()) {

                    win.webContents.send('yt:cached', link, localUrl(done));

                }

            };

            // 앞 몇 바이트로 종류를 본다 (webm / m4a / mp3 는 그대로, 나머지는 MP3 로 바꿔 둔다)
            let ext = '';

            if (head[0] === 0x1a && head[1] === 0x45) {

                ext = '.webm';

            } else if (head.subarray(4, 8).toString() === 'ftyp') {

                ext = '.m4a';

            } else if (head.subarray(0, 3).toString() === 'ID3' || (head[0] === 0xff && (head[1] & 0xe0) === 0xe0)) {

                ext = '.mp3';

            }

            if (ext) {

                const done = part.replace(/\.part$/, ext);

                fs.rename(part, done, (e) => {

                    if (!e) {

                        ready(done);

                    }

                });

                return;

            }

            const done = part.replace(/\.part$/, '.mp3');
            const c = spawn(binPath('ffmpeg'), ['-hide_banner', '-loglevel', 'error', '-y', '-i', part, '-vn', '-c:a', 'libmp3lame', '-b:a', '192k', done], { windowsHide: true });

            c.on('error', () => fs.rm(part, () => {}));
            c.on('close', (cc) => {

                fs.rm(part, () => {});

                if (cc === 0) {

                    ready(done);

                }

            });

        });

    });

    ytPipeProcs = [y, f];

    return new Response(Readable.toWeb(f.stdout), {
        status: 200,
        headers: { 'Content-Type': 'audio/mpeg', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' }
    });

}


async function radioResponse(id) {

    stopRadio();

    let src = '';

    try {

        src = await resolveRadio(id);

    } catch (e) {

        writeLog('라디오 주소 받기 실패 ' + id + ' : ' + e.message);

        return new Response('', { status: 502 });

    }

    const args = ['-hide_banner', '-loglevel', 'error'];

    // 인터넷 주소일 때만 브라우저처럼 보이게 (내 PC 파일에는 이 옵션이 없다)
    if (/^https?:/i.test(src)) {

        args.push('-user_agent', UA);

    }

    args.push('-i', src, '-vn', '-c:a', 'libmp3lame', '-b:a', '192k', '-f', 'mp3', 'pipe:1');

    const p = spawn(binPath('ffmpeg'), args, { windowsHide: true });

    let err = '';

    p.stderr.on('data', (d) => {

        err += d.toString();

    });

    p.on('error', () => writeLog('ffmpeg 를 찾을 수 없습니다 (bin 폴더 확인)'));

    p.on('close', (code) => {

        if (code && err) {

            writeLog('라디오 재생 오류 ' + id + ' : ' + err.slice(0, 400));

        }

    });

    radioProc = p;

    return new Response(Readable.toWeb(p.stdout), {
        status: 200,
        headers: { 'Content-Type': 'audio/mpeg', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' }
    });

}


// 문제 생겼을 때 원인을 볼 수 있게 기록을 남긴다 (설정 폴더의 log.txt)
function writeLog(text) {

    try {

        fs.appendFileSync(path.join(app.getPath('userData'), 'log.txt'), new Date().toISOString() + ' ' + text + '\n');

    } catch (e) {

        // 기록 실패는 무시

    }

}


// ---------------------------------------------------------------
// 유튜브 창: 사이트를 띄워 두고, 보고 있는 영상 주소를 붐박스 링크 칸에 알려 준다
// ---------------------------------------------------------------

function isVideoUrl(u) {

    return /youtube\.com\/(watch\?|shorts\/|live\/)|youtu\.be\//.test(u);

}


function openYoutube(link) {

    if (ytWin && !ytWin.isDestroyed()) {

        if (link && isVideoUrl(link) && ytWin.webContents.getURL() !== link) {

            ytWin.loadURL(link);

        }

        ytWin.show();
        ytWin.focus();

        return;

    }

    ytWin = new BrowserWindow({
        width: 1200,
        height: 820,
        title: 'YouTube',
        autoHideMenuBar: true,
        backgroundColor: '#0f0f0f',
        webPreferences: { partition: 'persist:youtube', contextIsolation: true, nodeIntegration: false }
    });

    ytWin.webContents.setUserAgent(UA);
    ytWin.loadURL(link && isVideoUrl(link) ? link : 'https://www.youtube.com/');

    const report = () => {

        const u = ytWin.webContents.getURL();

        if (isVideoUrl(u) && win && !win.isDestroyed()) {

            win.webContents.send('yt:url', u);

        }

    };

    ytWin.webContents.on('did-navigate', report);
    ytWin.webContents.on('did-navigate-in-page', report);

    // 새 창(광고 등)은 기본 브라우저로 넘긴다
    ytWin.webContents.setWindowOpenHandler(({ url }) => {

        shell.openExternal(url);

        return { action: 'deny' };

    });

    ytWin.on('closed', () => {

        ytWin = null;

    });

}


function pauseYoutubeWindow() {

    if (ytWin && !ytWin.isDestroyed()) {

        ytWin.webContents.executeJavaScript('document.querySelectorAll("video").forEach((v) => v.pause())').catch(() => {});

    }

}


// ---------------------------------------------------------------
// 녹음: 화면에서 받은 소리(webm)를 ffmpeg 로 MP3 로 바꿔 저장
// ---------------------------------------------------------------

async function chooseSaveDir() {

    const r = await pickPath(false, {
        title: '음원 저장 폴더 선택',
        defaultPath: musicDir(),
        buttonLabel: '이 폴더에 저장',
        properties: ['openDirectory', 'createDirectory']
    });

    if (r.canceled || !r.filePaths.length) {

        return '';

    }

    saveSettings({ saveDir: r.filePaths[0] });

    return r.filePaths[0];

}


// 음원 추출: 파일 이름 칸에 영상 제목을 넣어 둔 '저장' 창 (이름은 바꿔도 된다)
async function chooseSaveFile(title) {

    const safe = String(title).replace(/[\\/:*?"<>|]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) || 'YouTube 음원';
    const r = await pickPath(true, {
        title: '음원 저장 - 저장할 곳을 고르고 저장을 누르세요 (파일 이름은 바꿔도 됩니다)',
        defaultPath: path.join(musicDir(), safe + '.mp3'),
        buttonLabel: '저장',
        filters: [{ name: 'MP3', extensions: ['mp3'] }],
        properties: ['createDirectory', 'showOverwriteConfirmation']
    });

    if (r.canceled || !r.filePath) {

        return '';

    }

    saveSettings({ saveDir: path.dirname(r.filePath) });

    return r.filePath;

}


// 영상 제목만 빨리 받아 오기
function runYtTitle(link) {

    return new Promise((resolve) => {

        const p = ytSpawn(['--no-playlist', '--skip-download', '--print', '%(title)s', link], false);
        let out = '';

        p.stdout.on('data', (d) => {

            out += d;

        });

        p.on('error', () => resolve(''));
        p.on('close', () => resolve(out.trim().split(/\r?\n/)[0] || ''));

    });

}


function saveRecording(data, label) {

    return new Promise((resolve) => {

        const d = new Date();
        const pad = (n) => String(n).padStart(2, '0');
        const stamp = d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes()) + pad(d.getSeconds());
        const safe = (label || '').replace(/[\\/:*?"<>|]/g, '').slice(0, 40).trim();
        const name = '녹음 ' + stamp + (safe ? ' ' + safe : '') + '.mp3';
        const out = path.join(musicDir(), name);
        const tmp = path.join(os.tmpdir(), 'boombox-rec-' + Date.now() + '.webm');

        fs.writeFileSync(tmp, Buffer.from(data));

        const p = spawn(binPath('ffmpeg'), ['-y', '-hide_banner', '-loglevel', 'error', '-i', tmp, '-vn', '-c:a', 'libmp3lame', '-b:a', '192k', out], { windowsHide: true });
        let err = '';

        p.stderr.on('data', (x) => {

            err += x.toString();

        });

        p.on('error', () => resolve({ ok: false, error: 'ffmpeg 를 찾을 수 없습니다 (bin 폴더 확인)' }));

        p.on('close', (code) => {

            fs.rm(tmp, () => {});

            if (code === 0) {

                resolve({ ok: true, name: name, url: localUrl(out), path: out, type: 'MP3' });

            } else {

                writeLog('녹음 저장 실패: ' + err.slice(0, 400));
                resolve({ ok: false, error: '녹음 저장에 실패했습니다' });

            }

        });

    });

}


// ---------------------------------------------------------------
// IPC: 렌더러(화면)에서 요청하는 기능들
// ---------------------------------------------------------------

// 예전에 넣은 앨범 사진 파일 지우기
function removeCover() {

    if (settings.cover) {

        try {

            fs.unlinkSync(settings.cover);

        } catch (e) {

            // 이미 없음

        }

    }

}


function localUrl(file) {

    return 'proxy://file/?p=' + encodeURIComponent(file);

}


// 목록에 넣을 수 있는 음악 파일 (재생은 Chromium 이 직접 푼다)
const AUDIO_FILE = /\.(mp3|wav|flac|ogg|m4a)$/i;


function listMp3(dir, out) {

    let entries = [];

    try {

        entries = fs.readdirSync(dir, { withFileTypes: true });

    } catch (e) {

        return out;

    }

    for (const e of entries) {

        const full = path.join(dir, e.name);

        if (e.isDirectory()) {

            listMp3(full, out);

        } else if (AUDIO_FILE.test(e.name)) {

            out.push({ name: e.name, url: localUrl(full), path: full, type: 'MP3' });

        }

    }

    return out;

}


// M3U / M3U8 재생목록 파일을 읽어 곡 목록으로
function readPlaylist(file) {

    const base = path.dirname(file);
    let text = '';

    try {

        text = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');

    } catch (err) {

        return { ok: false, error: '읽지 못했습니다: ' + err.message };

    }

    const items = [];
    let title = '';
    let len = 0;
    let missing = 0;

    for (const raw of text.split(/\r?\n/)) {

        const line = raw.trim();

        if (!line) {

            continue;

        }

        if (line.startsWith('#EXTINF:')) {

            const m = line.match(/^#EXTINF:(-?\d+)[^,]*,(.*)$/);

            len = m ? Math.max(0, parseInt(m[1], 10)) : 0;
            title = m ? m[2].trim() : '';

            continue;

        }

        if (line.startsWith('#')) {

            continue;

        }

        if (/^https?:\/\//i.test(line)) {

            items.push({ type: 'YT', name: title || line, link: line, url: '', len: len });

        } else {

            const p = path.resolve(base, line.replace(/^file:\/\/\/?/i, ''));

            if (fs.existsSync(p)) {

                items.push({ type: 'MP3', name: title || path.basename(p), path: p, url: localUrl(p), len: len });

            } else {

                missing++;

            }

        }

        title = '';
        len = 0;

    }

    return { ok: true, name: path.basename(file, path.extname(file)), items: items, missing: missing };

}


// ---------------------------------------------------------------
// 파일 고르기 창: 스킨 색으로 된 프로그램 안 창 (윈도우 창은 원할 때만)
// pickPath(true) = 저장 창 { canceled, filePath }
// pickPath(false) = 열기 창 { canceled, filePaths }
// ---------------------------------------------------------------

let pickSeq = 0;
const pickWait = {};


function nativePick(save, opts) {

    return save ? dialog.showSaveDialog(win, opts) : dialog.showOpenDialog(win, opts);

}


async function pickPath(save, opts) {

    if (!win || win.isDestroyed()) {

        return save ? { canceled: true } : { canceled: true, filePaths: [] };

    }

    const props = opts.properties || [];
    const exts = [];

    for (const f of opts.filters || []) {

        exts.push(...f.extensions.map((x) => x.toLowerCase()));

    }

    const req = {
        save: save,
        title: opts.title || '',
        button: opts.buttonLabel || (save ? '저장' : '열기'),
        folder: props.includes('openDirectory'),
        multi: props.includes('multiSelections'),
        exts: exts,
        kind: (opts.filters && opts.filters[0] && opts.filters[0].name) || '',
        start: opts.defaultPath || settings.pickDir || app.getPath('music')
    };

    if (settings.nativeDialogs) {

        return nativePick(save, opts);

    }

    const r = await new Promise((resolve) => {

        const id = ++pickSeq;

        pickWait[id] = resolve;
        win.webContents.send('picker:open', id, req);

    });

    // 창 아래 '윈도우 창으로 열기' 를 누른 경우
    if (r && r.native) {

        return nativePick(save, Object.assign({}, opts, { defaultPath: r.dir || opts.defaultPath }));

    }

    if (r && r.dir) {

        saveSettings({ pickDir: r.dir });

    }

    if (save) {

        return r && r.path ? { canceled: false, filePath: r.path } : { canceled: true };

    }

    return r && r.paths && r.paths.length ? { canceled: false, filePaths: r.paths } : { canceled: true, filePaths: [] };

}


// 바로가기: 자주 쓰는 폴더와 드라이브
function pickPlaces() {

    const list = [];
    const add = (name, key) => {

        try {

            const p = app.getPath(key);

            if (fs.existsSync(p)) {

                list.push({ name: name, path: p, icon: key });

            }

        } catch (e) {

            // 없는 폴더는 건너뜀

        }

    };

    add('음악', 'music');
    add('다운로드', 'downloads');
    add('바탕 화면', 'desktop');
    add('문서', 'documents');
    add('사진', 'pictures');
    add('동영상', 'videos');
    add('내 폴더', 'home');

    if (process.platform === 'win32') {

        for (const c of 'CDEFGHIJKLMNOPQRSTUVWXYZ') {

            if (fs.existsSync(c + ':\\')) {

                list.push({ name: '로컬 디스크 (' + c + ':)', path: c + ':\\', icon: 'drive' });

            }

        }

    } else {

        list.push({ name: '컴퓨터 (/)', path: '/', icon: 'drive' });

    }

    return list;

}


// 폴더 안 목록 (폴더 먼저, 이름 순 · 숨김 파일 제외 · 고른 확장자만)
function pickList(dir, exts, folderOnly) {

    let entries = [];

    try {

        entries = fs.readdirSync(dir, { withFileTypes: true });

    } catch (e) {

        return { ok: false, error: '폴더를 열 수 없습니다', dir: dir };

    }

    const dirs = [];
    const files = [];

    for (const e of entries) {

        if (/^[.$]/.test(e.name) || /^(System Volume Information|desktop\.ini|thumbs\.db)$/i.test(e.name)) {

            continue;

        }

        const full = path.join(dir, e.name);
        let isDir = e.isDirectory();

        if (e.isSymbolicLink()) {

            try {

                isDir = fs.statSync(full).isDirectory();

            } catch (err) {

                continue;

            }

        }

        if (isDir) {

            dirs.push({ name: e.name, path: full, dir: true });

        } else if (!folderOnly) {

            const ext = path.extname(e.name).slice(1).toLowerCase();

            if (exts.length === 0 || exts.includes(ext) || exts.includes('*')) {

                let size = 0;

                try {

                    size = fs.statSync(full).size;

                } catch (err) {

                    size = 0;

                }

                files.push({ name: e.name, path: full, dir: false, size: size });

            }

        }

    }

    const byName = (a, b) => a.name.localeCompare(b.name, 'ko', { numeric: true, sensitivity: 'base' });

    dirs.sort(byName);
    files.sort(byName);

    const parent = path.dirname(dir);

    return { ok: true, dir: dir, parent: parent !== dir ? parent : '', sep: path.sep, items: dirs.concat(files) };

}


function setupIpc() {

    ipcMain.handle('settings:load', () => settings);

    // 파일 고르기 창
    ipcMain.on('picker:done', (e, id, r) => {

        const f = pickWait[id];

        delete pickWait[id];

        if (f) {

            f(r || {});

        }

    });
    ipcMain.handle('picker:places', () => pickPlaces());
    ipcMain.handle('picker:list', (e, dir, exts, folderOnly) => pickList(dir, exts || [], !!folderOnly));
    ipcMain.handle('picker:start', (e, p) => {

        // 시작 위치: 폴더면 그대로, 파일 경로면 그 폴더 + 이름, 없으면 위로 올라가며 찾는다
        let dir = p || app.getPath('music');
        let name = '';

        try {

            if (fs.existsSync(dir) && fs.statSync(dir).isDirectory()) {

                return { dir: dir, name: '' };

            }

        } catch (err) {

            // 아래에서 처리

        }

        name = path.basename(dir);
        dir = path.dirname(dir);

        while (dir && !fs.existsSync(dir) && path.dirname(dir) !== dir) {

            dir = path.dirname(dir);

        }

        return { dir: fs.existsSync(dir) ? dir : app.getPath('home'), name: name };

    });
    ipcMain.handle('picker:exists', (e, p) => fs.existsSync(p));
    ipcMain.handle('picker:mkdir', (e, dir, name) => {

        const p = path.join(dir, String(name || '').replace(/[\\/:*?"<>|]/g, '').trim());

        try {

            fs.mkdirSync(p);

            return { ok: true, path: p };

        } catch (err) {

            return { ok: false, error: '새 폴더를 만들 수 없습니다' };

        }

    });
    ipcMain.on('app:version', (e) => {

        e.returnValue = showVersion(app.getVersion());

    });

    ipcMain.handle('settings:save', (e, data) => {

        saveSettings(data);

        return true;

    });

    ipcMain.handle('files:open', async () => {

        const r = await pickPath(false, {
            title: '음악 파일 추가',
            properties: ['openFile', 'multiSelections'],
            filters: [{ name: '음악 (mp3, wav, flac, ogg, m4a)', extensions: ['mp3', 'wav', 'flac', 'ogg', 'm4a'] }]
        });

        if (r.canceled) {

            return [];

        }

        return r.filePaths.map((p) => ({ name: path.basename(p), url: localUrl(p), path: p, type: 'MP3' }));

    });

    // 재생목록 저장: 다른 플레이어에서도 열리는 M3U8 (UTF-8) 형식
    // 폴더는 고르지 않고 늘 내 음악\cocoNut\재생목록 에 저장한다 (같은 이름이면 덮어씀, 안드로이드와 같은 방식)
    ipcMain.handle('pl:save', async (e, items, name) => {

        let base = String(name || '').replace(/[\\/:*?"<>|\r\n]/g, ' ').replace(/\s+/g, ' ').trim().replace(/\.m3u8?$/i, '');

        if (!base) {

            base = '내 재생목록';

        }

        const file = path.join(plFolder(), base + '.m3u8');
        const lines = ['#EXTM3U'];

        for (const t of items) {

            const where = t.type === 'YT' ? t.link : t.path;

            if (!where) {

                continue;

            }

            lines.push('#EXTINF:' + (Math.round(t.len) || -1) + ',' + String(t.name || '').replace(/[\r\n]/g, ' '));
            lines.push(where);

        }

        try {

            fs.writeFileSync(file, lines.join('\r\n') + '\r\n', 'utf8');

        } catch (err) {

            writeLog('재생목록 저장 실패: ' + err.message);

            return { ok: false, error: '저장하지 못했습니다: ' + err.message };

        }

        return { ok: true, name: base, count: (lines.length - 1) / 2 };

    });

    // 저장해 둔 재생목록 (최근 것부터)
    ipcMain.handle('pl:list', () => {

        const dir = plFolder();
        const out = [];

        for (const f of fs.readdirSync(dir)) {

            if (!/\.m3u8?$/i.test(f)) {

                continue;

            }

            try {

                out.push({ name: f.replace(/\.m3u8?$/i, ''), file: path.join(dir, f), time: fs.statSync(path.join(dir, f)).mtimeMs });

            } catch (err) {

                // 읽을 수 없는 파일은 건너뜀

            }

        }

        out.sort((a, b) => b.time - a.time);

        return out;

    });

    // 목록에서 고른 재생목록 바로 불러오기
    ipcMain.handle('pl:loadFile', (e, file) => {

        if (!/\.m3u8?$/i.test(String(file || '')) || !fs.existsSync(file)) {

            return { ok: false, error: '재생목록 파일을 찾지 못했습니다' };

        }

        return readPlaylist(file);

    });

    // 다른 곳에서 찾기: 보통 파일 고르기 (재생목록 폴더에서 시작)
    ipcMain.handle('pl:load', async () => {

        const r = await pickPath(false, {
            title: '재생목록 불러오기',
            defaultPath: plFolder(),
            properties: ['openFile'],
            filters: [{ name: '재생목록', extensions: ['m3u8', 'm3u'] }]
        });

        if (r.canceled || !r.filePaths.length) {

            return null;

        }

        return readPlaylist(r.filePaths[0]);

    });

    // 앨범 사진: 사진을 골라 설정 폴더에 복사해 두고 그 주소를 돌려준다
    ipcMain.handle('cover:pick', async () => {

        const r = await pickPath(false, {
            title: '앨범 사진 고르기',
            properties: ['openFile'],
            filters: [{ name: '사진', extensions: ['jpg', 'jpeg', 'png', 'webp', 'bmp', 'gif'] }]
        });

        if (r.canceled || !r.filePaths.length) {

            return null;

        }

        const dir = app.getPath('userData');
        const dest = path.join(dir, 'cover-' + Date.now() + path.extname(r.filePaths[0]).toLowerCase());

        try {

            fs.copyFileSync(r.filePaths[0], dest);

        } catch (e) {

            writeLog('앨범 사진 복사 실패: ' + e.message);

            return null;

        }

        removeCover();
        saveSettings({ cover: dest });

        return localUrl(dest);

    });

    ipcMain.handle('cover:reset', () => {

        removeCover();
        saveSettings({ cover: null });

        return true;

    });

    // 가사
    ipcMain.handle('lyrics:get', (e, track) => lyrics.getLyrics(lyricsDir(), track));

    ipcMain.handle('lyrics:search', async (e, track) => {

        try {

            return await lyrics.searchLyrics((u, o) => net.fetch(u, o), track);

        } catch (err) {

            writeLog('가사 찾기 실패: ' + err.message);

            return { ok: false, error: '가사 서버에 연결하지 못했습니다. 잠시 뒤 다시 눌러 주세요' };

        }

    });

    ipcMain.handle('lyrics:save', (e, track, data) => {

        try {

            lyrics.writeSaved(lyricsDir(), track, data);

            return true;

        } catch (err) {

            writeLog('가사 저장 실패: ' + err.message);

            return false;

        }

    });

    ipcMain.handle('lyrics:pick', async (e, track) => {

        const r = await pickPath(false, {
            title: '가사 파일 고르기',
            properties: ['openFile'],
            filters: [{ name: '가사', extensions: ['lrc', 'txt'] }],
            defaultPath: track.path ? path.dirname(track.path) : undefined
        });

        if (r.canceled || !r.filePaths.length) {

            return { canceled: true };

        }

        try {

            const text = lyrics.decodeText(fs.readFileSync(r.filePaths[0]));

            if (!lyrics.parseLrc(text).lines.length) {

                return { ok: false, error: '가사가 들어 있지 않은 파일입니다' };

            }

            lyrics.writeSaved(lyricsDir(), track, { text: text, source: '고른 파일 · ' + path.basename(r.filePaths[0]) });

            return { ok: true };

        } catch (err) {

            writeLog('가사 파일 열기 실패: ' + err.message);

            return { ok: false, error: '가사 파일을 읽지 못했습니다' };

        }

    });

    // 곡 사이 광고
    ipcMain.handle('ads:get', () => adsData);

    ipcMain.on('ads:played', (e, id) => {

        if (AD_ID.test(id || '')) {

            statsHit('ad-' + id + '-play.txt');

        }

    });

    // 공지 한 줄: 한 번 보여 준 공지(id)는 다시 띄우지 않는다
    ipcMain.on('ads:notice-seen', (e, id) => {

        saveSettings({ noticeSeen: String(id || '') });

    });

    ipcMain.handle('ads:notice-seen-get', () => settings.noticeSeen || '');

    ipcMain.on('ads:open-notice', () => {

        if (adsData.notice && adsData.notice.link) {

            shell.openExternal(adsData.notice.link);

        }

    });

    ipcMain.on('ads:open', (e, id) => {

        const a = adsData.ads.find((x) => x.id === id);

        if (!a || !a.link) {

            return;

        }

        statsHit('ad-' + id + '-click.txt');

        shell.openExternal(a.link);

    });

    ipcMain.handle('cover:get', () => {

        return settings.cover && fs.existsSync(settings.cover) ? localUrl(settings.cover) : null;

    });

    // 탐색기에서 끌어다 놓은 파일 · 폴더 → 곡 목록 (재생목록 파일이면 그 목록)
    ipcMain.handle('files:dropped', (e, paths) => {

        const out = [];

        for (const p of paths || []) {

            let st = null;

            try {

                st = fs.statSync(p);

            } catch (err) {

                continue;

            }

            if (st.isDirectory()) {

                listMp3(p, out);

            } else if (AUDIO_FILE.test(p)) {

                out.push({ name: path.basename(p), url: localUrl(p), path: p, type: 'MP3' });

            } else if (/\.m3u8?$/i.test(p) && paths.length === 1) {

                return { playlist: readPlaylist(p) };

            }

        }

        return { items: out };

    });

    ipcMain.handle('folder:open', async () => {

        const r = await pickPath(false, {
            title: '폴더 가져오기',
            properties: ['openDirectory']
        });

        if (r.canceled || r.filePaths.length === 0) {

            return [];

        }

        return listMp3(r.filePaths[0], []);

    });

    ipcMain.handle('skin:set', (e, skin) => {

        saveSettings({ skin: skin });

        const base = SKINS[skin] || SKINS.skin1;
        const [w] = win.getContentSize();
        const h = Math.round(w * base.height / base.width);

        if (isMaximized()) {

            placeFull();

        } else {

            win.setAspectRatio(base.width / base.height);
            win.setContentSize(w, h);

        }

        return true;

    });

    // 창 끌어서 옮기기: 모양 창이라 직접 마우스 위치를 따라간다
    ipcMain.on('win:drag-start', () => {

        const c = screen.getCursorScreenPoint();
        const [x, y] = win.getPosition();
        const [w, h] = win.getSize();

        clearInterval(dragTimer);

        dragTimer = setInterval(() => {

            const p = screen.getCursorScreenPoint();

            win.setBounds({ x: x + p.x - c.x, y: y + p.y - c.y, width: w, height: h });

        }, 10);

    });

    ipcMain.on('win:drag-end', () => {

        clearInterval(dragTimer);
        dragTimer = null;

    });

    // Ctrl + 마우스 휠: 비율 그대로 확대 / 축소
    ipcMain.on('win:zoom', (e, d) => {

        const b = SKINS[settings.skin] || SKINS.skin1;
        const [w] = win.getContentSize();
        const area = screen.getDisplayMatching(win.getBounds()).workAreaSize;
        let scale = w / b.width + d;

        scale = Math.max(0.35, Math.min(scale, area.width / b.width, area.height / b.height));

        win.setContentSize(Math.round(b.width * scale), Math.round(b.height * scale));
        saveSettings({ scale: scale, maximized: false });

    });

    ipcMain.on('win:minimize', () => win.minimize());
    ipcMain.on('win:maximize', () => toggleMaximize());

    // 글자 칸 오른쪽 버튼: 잘라내기 · 복사 · 붙여넣기
    ipcMain.on('win:edit-menu', () => {

        Menu.buildFromTemplate([
            { label: '잘라내기', role: 'cut' },
            { label: '복사', role: 'copy' },
            { label: '붙여넣기', role: 'paste' },
            { type: 'separator' },
            { label: '모두 선택', role: 'selectAll' }
        ]).popup({ window: win });

    });
    // EJECT 를 누르면 뜨는 작은 메뉴
    ipcMain.on('pl:popup', () => {

        Menu.buildFromTemplate([
            { label: '재생목록 불러오기...', click: () => win.webContents.send('pl:menu', 'load') },
            { label: '재생목록 저장하기...', click: () => win.webContents.send('pl:menu', 'save') }
        ]).popup({ window: win });

    });
    ipcMain.on('win:close', () => win.close());

    ipcMain.on('win:menu', () => {

        const menu = Menu.buildFromTemplate([
            { label: '스킨 1 · 라디오 붐박스', type: 'radio', checked: settings.skin === 'skin1', click: () => win.webContents.send('skin:change', 'skin1') },
            { label: '스킨 2 · MP3 & YouTube', type: 'radio', checked: settings.skin === 'skin2', click: () => win.webContents.send('skin:change', 'skin2') },
            { type: 'separator' },
            { label: '재생목록 저장하기... (Ctrl+S)', click: () => win.webContents.send('pl:menu', 'save') },
            { label: '재생목록 불러오기... (Ctrl+O)', click: () => win.webContents.send('pl:menu', 'load') },
            { type: 'separator' },
            { label: '가사 보기 (L)', click: () => win.webContents.send('lyrics:toggle') },
            { type: 'separator' },
            { label: 'cocoNut MP3 정보', click: () => showAbout() },
            { label: '도움말 (F1)', click: () => win.webContents.send('help:toggle') },
            { label: '새 버전 확인...', click: () => checkUpdate(true) },
            { label: 'yt-dlp 업데이트', click: () => updateYtdlp(true) },
            { label: '문제 기록(log.txt) 열기', click: () => shell.openPath(path.join(app.getPath('userData'), 'log.txt')) },
            // 개발자 PC 에만 (userData/dev.flag)
            ...(devMode() ? [
                { type: 'separator' },
                { label: '광고 시험 폴더 열기', click: () => openAdsLocal() },
                { label: '광고 바로 틀기', click: () => win.webContents.send('ads:play-now') },
                { label: '광고 시험 끝내기' + (adsLocalOn() ? '' : ' (지금은 원격 광고)'), enabled: adsLocalOn(), click: () => endAdsLocal() }
            ] : []),
            { type: 'separator' },
            { label: '항상 위에 표시', type: 'checkbox', checked: win.isAlwaysOnTop(), click: (m) => win.setAlwaysOnTop(m.checked) },
            { label: isMaximized() ? '원래 크기로' : '최대 크기로', click: () => toggleMaximize() },
            { label: '앨범 사진 바꾸기...', enabled: settings.skin === 'skin2', click: () => win.webContents.send('cover:menu', 'pick') },
            { label: '앨범 사진 원래대로', enabled: settings.skin === 'skin2' && !!settings.cover, click: () => win.webContents.send('cover:menu', 'reset') },
            { type: 'separator' },
            { label: '파일 고르기를 윈도우 창으로', type: 'checkbox', checked: !!settings.nativeDialogs, click: (m) => saveSettings({ nativeDialogs: m.checked }) },
            { label: '음원 저장 폴더 열기', click: () => shell.openPath(musicDir()) },
            { label: '음원 저장 폴더 바꾸기...', click: () => chooseSaveDir() },
            { type: 'separator' },
            { label: '최소화', click: () => win.minimize() },
            { label: '종료', click: () => win.close() }
        ]);

        menu.popup({ window: win });

    });

    // 유튜브 사이트 창 띄우기 / 그 창의 영상 멈추기
    // 유튜브: 기본은 PC 의 기본 브라우저(로그인된 크롬 · 엣지 등)로 연다
    ipcMain.handle('yt:browse', (e, link) => {

        // 프로그램 안 창으로 여는 설정은 뺐다 (늘 기본 브라우저)
        const isVideo = /(youtube\.com\/(watch\?|shorts\/)|youtu\.be\/)/.test(link || '');

        shell.openExternal(isVideo ? link : 'https://www.youtube.com/');

        return 'browser';

    });

    // 복사해 둔 유튜브 주소를 읽어 온다 (브라우저에서 주소를 복사하고 돌아오면 자동으로 링크 칸에)
    ipcMain.handle('clip:read', () => clipboard.readText());
    ipcMain.on('yt:pause-browser', () => pauseYoutubeWindow());

    // 채널 찾기: 이 방송이 실제로 잡히는지 확인 (주소 받기 + 첫 응답)
    ipcMain.handle('radio:check', async (e, id) => {

        try {

            const src = await resolveRadio(id);

            if (!/^https?:/i.test(src)) {

                return { ok: fs.existsSync(src) };

            }

            const ctl = new AbortController();
            const timer = setTimeout(() => ctl.abort(), 6000);
            const res = await net.fetch(src, { headers: { 'User-Agent': UA }, signal: ctl.signal });

            clearTimeout(timer);

            return { ok: res.ok };

        } catch (err) {

            writeLog('채널 확인 실패 ' + id + ' : ' + err.message);

            return { ok: false };

        }

    });

    // 라디오 끄기
    ipcMain.on('radio:stop', () => stopRadio());

    // 녹음 저장
    ipcMain.handle('rec:save', (e, data, label) => saveRecording(data, label));

    // 유튜브: 재생용 오디오 주소와 제목 얻기
    ipcMain.handle('yt:info', (e, link) => {

        stopYtPrefetch(link);

        // 빨리 여러 곡을 누르면 앞서 누른 곡의 정보 받기는 그만둔다
        if (ytInfoNow && ytInfoNow.link !== link) {

            ytInfoNow.stopped = true;
            killTree(ytInfoNow.p);

        }

        return runYtInfo(link);

    });

    // 화면 쪽에서 남기는 기록 (느릴 때 원인 찾기용)
    ipcMain.on('app:log', (e, text) => writeLog(String(text).slice(0, 500)));

    // 유튜브 재생목록 · 믹스: 영상 목록만 빨리 받기
    ipcMain.handle('yt:list', (e, link) => runYtList(link));

    // 이미 다 받아 둔 유튜브 소리가 있으면 그 파일 주소 (바로 틀고 옮겨 듣기 가능)
    // 다음 곡 · 이전 곡 소리 미리 받기 (차례대로)
    ipcMain.on('yt:prefetch', (e, links) => {

        // 예전 요청은 버리고 지금 곡 주변만 받는다
        ytPrefetchQueue.length = 0;

        for (const l of [].concat(links || [])) {

            ytPrefetch(l);

        }

    });

    ipcMain.handle('yt:cache-get', async (e, link) => {

        // 지금 미리 받는 중인 곡: 거의 다 받았으면(6초 넘게 받는 중) 기다리고,
        // 막 시작했으면 멈추고 바로 주소를 받아 튼다 (기다리는 것보다 빠르다)
        if (ytPrefetchBusy[link]) {

            if (ytPrefetchNow && ytPrefetchNow.link === link && Date.now() - ytPrefetchNow.t0 < 6000) {

                stopYtPrefetch(null);

            } else {

                await ytPrefetchBusy[link];

            }

        } else if (!(ytCache[link] && fs.existsSync(ytCache[link]))) {

            // 받아 둔 파일이 없으면 곧 주소를 받아야 하므로 다른 곡 미리 받기는 멈춘다
            stopYtPrefetch(null);

        }

        return ytCache[link] && fs.existsSync(ytCache[link]) ? localUrl(ytCache[link]) : null;

    });

    // 유튜브: 음원 추출 (MP3 저장) - 추출할 때마다 저장 폴더를 고른다 (지난번 폴더가 기본)
    ipcMain.handle('yt:extract', async (e, link, title) => {

        // 제목을 모르면 먼저 물어본다 (파일 이름 칸에 미리 넣어 두기 위해)
        if (!title) {

            title = await runYtTitle(link);

        }

        const out = await chooseSaveFile(title || 'YouTube 음원');

        if (!out) {

            return { ok: false, cancel: true, error: '음원 추출을 취소했습니다' };

        }

        return runYtExtract(link, false, out);

    });

}


// 재생목록 저장 폴더: 내 음악\cocoNut\재생목록 (안드로이드는 Music/cocoNut/재생목록)
function plFolder() {

    const dir = path.join(app.getPath('music'), 'cocoNut', '재생목록');

    fs.mkdirSync(dir, { recursive: true });

    return dir;

}


// 사용자가 고른 가사와 맞춘 시간을 두는 곳
function lyricsDir() {

    return path.join(app.getPath('userData'), 'lyrics');

}


function musicDir() {

    // 사용자가 고른 저장 폴더가 있으면 그곳, 없으면 내 음악\Boombox Player
    const dir = settings && settings.saveDir ? settings.saveDir : path.join(app.getPath('music'), 'Boombox Player');

    fs.mkdirSync(dir, { recursive: true });

    return dir;

}


// yt-dlp 공통 설정
// 유튜브는 2025년부터 자바스크립트 실행기가 있어야 주소를 풀 수 있다.
// bin 에 deno.exe 가 있으면 그것을, 없으면 이 프로그램에 들어 있는 Node(Electron) 를 쓴다.
// plain = true 이면 실행기 없이 0.1 버전과 같은 방식 (실패했을 때 다시 시도용)
function ytBaseArgs(plain) {

    const args = ['--encoding', 'utf-8'];

    if (!plain) {

        const deno = binPath('deno');

        if (path.isAbsolute(deno)) {

            args.push('--js-runtimes', 'deno:' + deno);

        }

        args.push('--js-runtimes', 'node:' + process.execPath);

    }

    const ffmpeg = binPath('ffmpeg');

    if (path.isAbsolute(ffmpeg)) {

        args.push('--ffmpeg-location', path.dirname(ffmpeg));

    }

    return args;

}


function ytSpawn(args, plain, binary) {

    const env = Object.assign({}, process.env, { PYTHONUTF8: '1', PYTHONIOENCODING: 'utf-8' });

    if (!plain) {

        env.ELECTRON_RUN_AS_NODE = '1';

    }

    const p = spawn(binPath('yt-dlp'), ytBaseArgs(plain).concat(args), { windowsHide: true, env: env });

    // 소리 데이터를 그대로 받을 때(binary)는 글자로 바꾸지 않는다
    if (!binary) {

        p.stdout.setEncoding('utf8');

    }

    p.stderr.setEncoding('utf8');

    return p;

}


function ytError(err, fallback) {

    writeLog('yt-dlp 오류:\n' + err.slice(-1500));

    const line = err.split(/\r?\n/).filter((l) => l.indexOf('ERROR') >= 0).pop();

    return (line || fallback).replace(/^ERROR:\s*/, '').slice(0, 140);

}


// 유튜브 재생목록(믹스 포함)의 영상 번호 · 제목 · 길이만 빨리 받는다 (최대 100곡)
function runYtList(link) {

    return new Promise((resolve) => {

        const t0 = Date.now();
        const p = ytSpawn(['--flat-playlist', '-I', '1:100', '--print', '%(id)s\t%(title)s\t%(duration)s', link], false);
        let out = '';
        let err = '';

        p.stdout.on('data', (d) => {

            out += d;

        });

        p.stderr.on('data', (d) => {

            err += d.toString();

        });

        p.on('error', () => resolve({ ok: false, error: 'yt-dlp 프로그램을 찾을 수 없습니다 (bin 폴더 확인)' }));

        p.on('close', () => {

            writeLog('유튜브 재생목록 ' + (Date.now() - t0) + 'ms : ' + link);

            const entries = [];

            for (const line of out.split(/\r?\n/)) {

                const c = line.split('\t');

                if (/^[\w-]{11}$/.test(c[0] || '')) {

                    entries.push({ id: c[0], title: c[1] && c[1] !== 'NA' ? c[1] : c[0], duration: parseInt(c[2], 10) || 0 });

                }

            }

            if (entries.length) {

                resolve({ ok: true, entries: entries });

            } else {

                resolve({ ok: false, error: ytError(err, '재생목록을 가져오지 못했습니다') });

            }

        });

    });

}


let ytInfoNow = null;               // 지금 정보 받는 중인 일 { p, link, stopped }


function runYtInfo(link, plain) {

    return new Promise((resolve) => {

        const args = ['-f', 'bestaudio/best', '--no-playlist', '--print', '%(title)s', '--print', '%(duration)s', '--print', '%(http_headers)j', '-g', link];
        const p = ytSpawn(args, plain);
        const t0 = Date.now();
        const job = { p: p, link: link, stopped: false };

        ytInfoNow = job;
        let out = '';
        let err = '';

        p.stdout.on('data', (d) => {

            out += d;

        });

        p.stderr.on('data', (d) => {

            err += d.toString();

        });

        p.on('error', () => resolve({ ok: false, error: 'yt-dlp 프로그램을 찾을 수 없습니다 (bin 폴더 확인)' }));

        p.on('close', (code) => {

            if (ytInfoNow === job) {

                ytInfoNow = null;

            }

            // 다른 곡을 눌러서 그만둔 것
            if (job.stopped) {

                writeLog('유튜브 정보 받기 그만둠 (다른 곡) ' + (Date.now() - t0) + 'ms : ' + link);
                resolve({ ok: false, error: '다른 곡을 골라 그만두었습니다' });

                return;

            }

            // 정보 받는 데 걸린 시간 (느릴 때 원인 찾기용)
            writeLog('유튜브 정보 ' + (Date.now() - t0) + 'ms : ' + link);

            const lines = out.trim().split(/\r?\n/);

            if (code === 0 && lines.length >= 3) {

                const direct = lines[lines.length - 1];
                let hdr = '';

                // 유튜브 주소는 yt-dlp 가 쓴 것과 같은 머리글(User-Agent 등)로 열어야 열린다
                if (lines.length >= 4 && lines[2].charAt(0) === '{') {

                    hdr = '&h=' + encodeURIComponent(lines[2]);

                }

                // HLS(m3u8) 같은 조각 방송은 소리 태그가 바로 못 여므로 예비 방식으로 바로 흘린다
                const piece = /\.m3u8|manifest|\/hls\//i.test(direct);

                resolve({
                    ok: true,
                    title: lines[0],
                    duration: parseInt(lines[1], 10) || 0,
                    url: piece
                        ? 'proxy://ytpipe/?u=' + encodeURIComponent(link)
                        : 'proxy://stream/?u=' + encodeURIComponent(direct) + hdr + '&l=' + encodeURIComponent(link)
                });

            } else {

                const e = ytError(err, '유튜브 정보를 가져오지 못했습니다');

                // 실행기 방식이 실패하면 예전(0.1) 방식으로 한 번 더
                if (!plain) {

                    writeLog('실행기 방식 실패, 기본 방식으로 다시 시도');
                    resolve(runYtInfo(link, true));

                } else {

                    resolve({ ok: false, error: e });

                }

            }

        });

    });

}


function runYtExtract(link, plain, outFile) {

    return new Promise((resolve) => {

        const dir = musicDir();

        // 고른 파일 이름 그대로 (yt-dlp 이름 틀에서 % 는 %% 로 써야 한다)
        const tmpl = outFile
            ? outFile.replace(/\.mp3$/i, '').replace(/%/g, '%%') + '.%(ext)s'
            : path.join(dir, '%(title)s.%(ext)s');
        const args = [
            '-x', '--audio-format', 'mp3', '--audio-quality', '0',
            '--no-playlist', '--newline', '--force-overwrites',
            '-o', tmpl,
            '--print', 'after_move:filepath',
            // --print 를 쓰면 진행 표시가 꺼지므로, 진행률을 따로 한 줄씩 받는다
            '--progress',
            '--progress-template', 'download:DL %(progress.downloaded_bytes)s/%(progress.total_bytes)s/%(progress.total_bytes_estimate)s/%(progress.fragment_index)s/%(progress.fragment_count)s'
        ];

        args.push(link);

        const p = ytSpawn(args, plain);
        let saved = '';
        let rest = '';
        let err = '';

        p.stdout.on('data', (d) => {

            const lines = (rest + d).split(/\r?\n/);

            rest = lines.pop();

            for (const line of lines) {

                const m = line.match(/\[download\]\s+([\d.]+)%/);
                const dl = line.match(/^DL (\S+)\/(\S+)\/(\S+)\/(\S+)\/(\S+)/);

                if (dl) {

                    const got = parseFloat(dl[1]);
                    const total = parseFloat(dl[2]) || parseFloat(dl[3]);
                    const fi = parseFloat(dl[4]);
                    const fc = parseFloat(dl[5]);
                    let pct = -1;

                    if (total > 0 && got >= 0) {

                        pct = got / total * 100;

                    } else if (fc > 0) {

                        pct = fi / fc * 100;

                    }

                    if (pct >= 0) {

                        // 내려받기가 끝나면 MP3 로 바꾸는 중(101)으로 표시
                        win.webContents.send('yt:progress', pct >= 100 ? 101 : Math.floor(pct));

                    }

                } else if (m) {

                    win.webContents.send('yt:progress', Math.floor(parseFloat(m[1])));

                } else if (line.indexOf('[ExtractAudio]') >= 0) {

                    // 내려받기 끝, MP3 로 바꾸는 중
                    win.webContents.send('yt:progress', 101);

                } else if (/\.mp3$/i.test(line.trim())) {

                    saved = line.trim();

                }

            }

        });

        p.stderr.on('data', (d) => {

            err += d;

        });

        p.on('error', () => resolve({ ok: false, error: 'yt-dlp 프로그램을 찾을 수 없습니다 (bin 폴더 확인)' }));

        p.on('close', (code) => {

            if (/\.mp3$/i.test(rest.trim())) {

                saved = rest.trim();

            }

            if (code === 0 && saved && fs.existsSync(saved)) {

                resolve({ ok: true, name: path.basename(saved), url: localUrl(saved), path: saved, type: 'MP3' });

            } else {

                const e = ytError(err, '음원 추출에 실패했습니다');

                if (!plain) {

                    writeLog('실행기 방식 실패, 기본 방식으로 다시 시도');
                    resolve(runYtExtract(link, true, outFile));

                } else {

                    resolve({ ok: false, error: e });

                }

            }

        });

    });

}


// ---------------------------------------------------------------
// 시작
// ---------------------------------------------------------------
// 새 버전 알림 (GitHub 릴리스)
// 켤 때 한 번 조용히 확인하고, 메뉴에서 직접 확인할 수도 있다
// ---------------------------------------------------------------

const UPDATE_REPO = 'hp7256/coconut-mp3';


// 버전 비교 (a 가 크면 양수)
//   '0.3.10' 과 '0.3.9', 날짜 버전 '26.12.03-2' 와 '26.12.3-1' 도 비교한다 (뒤의 -숫자 는 그날의 빌드 차수)
function compareVersion(a, b) {

    const pa = String(a).replace(/^v/i, '').split(/[.-]/).map((n) => parseInt(n, 10) || 0);
    const pb = String(b).replace(/^v/i, '').split(/[.-]/).map((n) => parseInt(n, 10) || 0);

    for (let i = 0; i < Math.max(pa.length, pb.length); i++) {

        const d = (pa[i] || 0) - (pb[i] || 0);

        if (d !== 0) {

            return d;

        }

    }

    return 0;

}


// 화면에 보일 버전: package.json 의 '26.12.3-1' → '26.12.03-1' (월 · 일은 두 자리)
//   package.json 에는 빌드 도구가 받아 주는 꼴(앞자리 0 없음)로 적는다
function showVersion(v) {

    const m = String(v || '').replace(/^v/i, '').match(/^(\d+)\.(\d+)\.(\d+)(-\d+)?$/);

    if (!m || parseInt(m[1], 10) < 20) {

        return String(v || '');

    }

    return m[1] + '.' + m[2].padStart(2, '0') + '.' + m[3].padStart(2, '0') + (m[4] || '');

}


// 릴리스 설명의 마크다운 기호(## ** ` 등)를 빼고, "받는 법" 줄은 숨긴다 (업데이트 창에 보일 글)
function plainNotes(md) {

    return String(md || '')
        .split(/\r?\n/)
        .filter((l) => !/^\s*#\s/.test(l) && !/^\s*##\s/.test(l) && !/받는 법/.test(l))
        .map((l) => l.replace(/^\s*#{1,6}\s*/, '').replace(/\*\*/g, '').replace(/`/g, '').replace(/^\s*[-*]\s+/, '• '))
        .join('\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();

}


// ---------------------------------------------------------------
// 설치 집계: GitHub 의 "받은 횟수" 로 센다 (보내는 내용 없음)
//   처음 켤 때 한 번 install.txt, 하루 한 번 daily.txt 를 받는다
//   숫자는 stats 릴리스 설명에 날마다 표로 정리된다 (.github/workflows/stats.yml)
// 오른쪽 메뉴 "사용 통계 보내기" 를 끄면 받지 않는다
// ---------------------------------------------------------------

const STATS_BASE = 'https://github.com/' + UPDATE_REPO + '/releases/download/stats/';


function statsDay() {

    return new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);

}


async function statsHit(name) {

    try {

        const res = await net.fetch(STATS_BASE + name, { headers: { 'User-Agent': 'cocoNut-MP3' } });

        await res.arrayBuffer();

        return res.ok;

    } catch (e) {

        // 인터넷이 없으면 다음에 다시

        return false;

    }

}


// 사용 집계는 늘 보낸다 (끄는 메뉴는 뺐다, 개인 정보는 보내지 않음)
async function sendStats() {

    if (!settings.statsInstalled) {

        if (await statsHit('install.txt')) {

            saveSettings({ statsInstalled: true });

        }

    }

    const day = statsDay();

    if (settings.statsDay !== day) {

        if (await statsHit('daily.txt')) {

            saveSettings({ statsDay: day });

        }

    }

}


// ---------------------------------------------------------------
// 곡 사이 광고 (데코데스크 광고와 같은 방식)
//   광고 목록: 저장소 main 의 ads/ads.json, 공지 한 줄: ads/notice.json
//   소리 · 그림은 ads/ 폴더의 파일 이름이나 https 주소 (mp3 파일을 바로 가리키는 주소)
//   켤 때와 6시간마다 목록을 받고, 소리 · 그림은 미리 받아 둔다 (userData/ads)
//   목록이 없거나 비었거나 인터넷이 없으면 지난번 목록, 그것도 없으면 광고 없이 지금처럼
//   틀린 횟수 · 누른 횟수는 stats 릴리스의 ad-<id>-play.txt · ad-<id>-click.txt 받은 횟수
//
//   개발자 PC (userData/dev.flag 가 있을 때만):
//     ads-local/ads.json 이 있으면 원격 대신 그 폴더를 쓰고, 고치면 0.5초 뒤 다시 읽는다
//     오른쪽 메뉴에 "광고 시험 폴더 열기 · 광고 바로 틀기 · 광고 시험 끝내기"
// ---------------------------------------------------------------

const ADS_BASE = 'https://raw.githubusercontent.com/' + UPDATE_REPO + '/main/ads/';
const AD_ID = /^[a-z0-9_-]{1,40}$/;
const AD_FILE = /^[A-Za-z0-9._-]{1,80}$/;
let adsData = { every: 3, gapMin: 30, seconds: 8, contact: '', ads: [], notice: null };
let adsWatch = null;
let adsWatchTimer = null;


function adsDir() {

    return path.join(app.getPath('userData'), 'ads');

}


function adsLocalDir() {

    return path.join(app.getPath('userData'), 'ads-local');

}


function devMode() {

    return fs.existsSync(path.join(app.getPath('userData'), 'dev.flag'));

}


function adsLocalOn() {

    return devMode() && fs.existsSync(path.join(adsLocalDir(), 'ads.json'));

}


// 소리 · 그림 하나를 준비: 시험 폴더면 그 파일, 아니면 받아서 보관 (이미 있으면 그대로)
async function adMedia(src) {

    src = String(src || '').trim();

    if (!src) {

        return '';

    }

    if (adsLocalOn() && AD_FILE.test(src)) {

        const p = path.join(adsLocalDir(), src);

        if (!fs.existsSync(p)) {

            throw new Error('없는 파일 ' + src);

        }

        return p;

    }

    let url = '';
    let name = '';

    if (/^https:\/\//i.test(src)) {

        const ext = (src.split('?')[0].match(/\.(mp3|m4a|ogg|wav|jpg|jpeg|png|webp|gif)$/i) || ['.bin'])[0].toLowerCase();

        url = src;
        name = 'u-' + require('crypto').createHash('sha1').update(src).digest('hex').slice(0, 16) + ext;

    } else if (AD_FILE.test(src)) {

        url = ADS_BASE + encodeURIComponent(src);
        name = src;

    } else {

        throw new Error('잘못된 이름 ' + src);

    }

    const file = path.join(adsDir(), name);

    if (fs.existsSync(file) && fs.statSync(file).size > 0) {

        return file;

    }

    const res = await net.fetch(url, { headers: { 'User-Agent': 'cocoNut-MP3' } });

    if (!res.ok) {

        throw new Error('HTTP ' + res.status);

    }

    const buf = Buffer.from(await res.arrayBuffer());

    fs.mkdirSync(adsDir(), { recursive: true });
    fs.writeFileSync(file + '.part', buf);
    fs.renameSync(file + '.part', file);

    return file;

}


async function adsJson(name) {

    if (adsLocalOn()) {

        try {

            return JSON.parse(fs.readFileSync(path.join(adsLocalDir(), name), 'utf8'));

        } catch (e) {

            return null;

        }

    }

    try {

        const res = await net.fetch(ADS_BASE + name + '?t=' + Date.now(), { headers: { 'User-Agent': 'cocoNut-MP3', 'Cache-Control': 'no-cache' } });

        return res.ok ? await res.json() : null;

    } catch (e) {

        return null;

    }

}


async function loadAds() {

    const list = await adsJson('ads.json');

    if (!list || typeof list !== 'object') {

        // 목록을 못 받으면 지난번 목록을 그대로 쓴다
        return;

    }

    const day = statsDay();
    const ready = [];
    const keep = new Set();

    for (const a of Array.isArray(list.ads) ? list.ads : []) {

        if (!a || !AD_ID.test(a.id || '') || a.off) {

            continue;

        }

        if ((a.from && day < a.from) || (a.to && day > a.to)) {

            continue;

        }

        try {

            const audio = await adMedia(a.audio);
            const image = await adMedia(a.image);

            // 소리도 그림도 글자도 없으면 보여 줄 것이 없다
            if (!audio && !image && !a.title) {

                continue;

            }

            keep.add(path.basename(audio));
            keep.add(path.basename(image));
            ready.push({
                id: a.id,
                title: String(a.title || '').slice(0, 80),
                text: String(a.text || '').slice(0, 120),
                link: /^https:\/\//i.test(a.link || '') ? a.link : '',
                audio: audio ? localUrl(audio) : '',
                image: image ? localUrl(image) : '',
                bg: /^#[0-9a-f]{3,8}$/i.test(a.bg || '') ? a.bg : '',
                color: /^#[0-9a-f]{3,8}$/i.test(a.color || '') ? a.color : '',
                weight: Math.max(0, Math.min(100, Number(a.weight) || 1))
            });

        } catch (e) {

            // 이 광고 파일을 못 받으면 이번에는 빼고 다음에 다시
            writeLog('광고 파일을 받지 못함 ' + a.id + ' ' + e.message);

        }

    }

    const notice = await adsJson('notice.json');

    adsData = {
        every: Math.max(1, Math.min(50, parseInt(list.every, 10) || 3)),
        gapMin: Math.max(0, Math.min(1440, parseInt(list.gapMin, 10) || 0)),
        seconds: Math.max(3, Math.min(60, parseInt(list.seconds, 10) || 8)),
        contact: String(list.contact || '').slice(0, 80),
        ads: ready,
        notice: notice && notice.id && notice.text ? {
            id: String(notice.id).slice(0, 40),
            text: String(notice.text).slice(0, 200),
            link: /^https:\/\//i.test(notice.link || '') ? notice.link : ''
        } : null
    };

    if (win && !win.isDestroyed()) {

        win.webContents.send('ads:changed');

    }

    // 목록에서 빠진 광고 파일은 지운다 (시험 폴더를 쓸 때는 건드리지 않음)
    if (adsLocalOn()) {

        return;

    }

    try {

        for (const name of fs.readdirSync(adsDir())) {

            if (!keep.has(name)) {

                fs.rmSync(path.join(adsDir(), name), { force: true });

            }

        }

    } catch (e) {

        // 폴더가 없으면 그냥 둔다

    }

}


// 개발자 PC: 시험 폴더를 지켜보다가 고치면 0.5초 뒤 다시 읽기
function watchAdsLocal() {

    if (adsWatch || !devMode()) {

        return;

    }

    try {

        fs.mkdirSync(adsLocalDir(), { recursive: true });
        adsWatch = fs.watch(adsLocalDir(), () => {

            clearTimeout(adsWatchTimer);
            adsWatchTimer = setTimeout(loadAds, 500);

        });

    } catch (e) {

        adsWatch = null;

    }

}


// 개발자 PC 메뉴: 광고 시험 폴더 열기 (처음이면 견본을 넣어 둔다)
function openAdsLocal() {

    const dir = adsLocalDir();
    const off = dir + '.off';

    if (!fs.existsSync(path.join(dir, 'ads.json')) && fs.existsSync(off)) {

        fs.rmSync(dir, { recursive: true, force: true });
        fs.renameSync(off, dir);

    }

    fs.mkdirSync(dir, { recursive: true });

    if (!fs.existsSync(path.join(dir, 'ads.json'))) {

        fs.writeFileSync(path.join(dir, 'ads.json'), JSON.stringify({
            _설명: '광고 시험 폴더. 이 파일이 있는 동안 이 PC 는 원격 대신 여기 광고를 씁니다. 소리 · 그림 파일은 이 폴더에 넣고 이름만 적으세요.',
            every: 1,
            gapMin: 0,
            seconds: 8,
            contact: '광고 문의 · 여기에 연락처',
            ads: [
                { id: 'test-card', title: '이 자리에 광고하세요', text: '곡과 곡 사이 cocoNut MP3 광고 자리', link: 'https://example.com', bg: '#22313a', color: '#ffffff' }
            ]
        }, null, 4), 'utf8');
        fs.writeFileSync(path.join(dir, 'notice.json'), JSON.stringify({ id: 'test-1', text: '광고 시험 중입니다.', link: '' }, null, 4), 'utf8');

    }

    watchAdsLocal();
    loadAds();
    shell.openPath(dir);

}


// 개발자 PC 메뉴: 광고 시험 끝내기 (폴더를 ads-local.off 로 옮겨 둔다)
function endAdsLocal() {

    const dir = adsLocalDir();
    const off = dir + '.off';

    if (fs.existsSync(dir)) {

        fs.rmSync(off, { recursive: true, force: true });

        if (adsWatch) {

            adsWatch.close();
            adsWatch = null;

        }

        fs.renameSync(dir, off);

    }

    loadAds();

}


async function checkUpdate(manual) {

    let rel = null;

    try {

        const res = await net.fetch('https://api.github.com/repos/' + UPDATE_REPO + '/releases/latest', {
            headers: { 'Accept': 'application/vnd.github+json', 'User-Agent': 'cocoNut-MP3' }
        });

        if (!res.ok) {

            throw new Error('HTTP ' + res.status);

        }

        rel = await res.json();

    } catch (e) {

        writeLog('업데이트 확인 실패 ' + e.message);

        if (manual && win) {

            dialog.showMessageBox(win, { type: 'warning', title: '업데이트 확인', message: '새 버전 정보를 가져오지 못했습니다.', detail: '인터넷 연결을 확인해 주세요.' });

        }

        return;

    }

    const latest = String(rel.tag_name || '').replace(/^v/i, '');
    const current = showVersion(app.getVersion());

    if (!latest || compareVersion(latest, current) <= 0) {

        if (manual && win) {

            dialog.showMessageBox(win, { type: 'info', title: '업데이트 확인', message: '지금 최신 버전입니다. (' + current + ')' });

        }

        return;

    }

    // 켤 때 확인에서는 "이 버전 건너뛰기" 한 버전은 다시 묻지 않는다
    if (!manual && settings.skipVersion === latest) {

        return;

    }

    if (!win) {

        return;

    }

    const r = await dialog.showMessageBox(win, {
        type: 'info',
        title: '새 버전',
        message: 'cocoNut MP3 새 버전 ' + latest + ' 이(가) 나왔습니다.',
        detail: '지금 버전: ' + current + '\n\n' + plainNotes(rel.body).slice(0, 600),
        buttons: ['지금 업데이트', '나중에', '이 버전 건너뛰기'],
        defaultId: 0,
        cancelId: 1
    });

    if (r.response === 0) {

        installUpdate(rel, latest);

    } else if (r.response === 2) {

        saveSettings({ skipVersion: latest });

    }

}


// 화면 표시창에 짧게 알리기
function updMsg(text) {

    if (win && !win.isDestroyed()) {

        win.webContents.send('upd:msg', text);

    }

}


// 켜져 있는 exe 를 .old 로 비키고, 받은 새 exe 를 제 이름으로 둔다 (성공하면 true)
function swapNow(part, newExe, oldExe) {

    const aside = oldExe + '.old';

    try {

        try {

            fs.unlinkSync(aside);

        } catch (e) {

            // 예전 .old 가 없으면 그만

        }

        fs.renameSync(oldExe, aside);

    } catch (e) {

        writeLog('업데이트 이름 바꾸기 실패(지금 exe) ' + e.message);
        return false;

    }

    try {

        fs.renameSync(part, newExe);

    } catch (e) {

        writeLog('업데이트 이름 바꾸기 실패(새 exe) ' + e.message);

        // 되돌려 놓는다
        try {

            fs.renameSync(aside, oldExe);

        } catch (x) {

            // 되돌리지 못하면 PowerShell 방식이 .old 없이 처리한다

        }

        return false;

    }

    writeLog('업데이트 바꿈 → ' + newExe);
    return true;

}


// 켤 때: 인터넷에서 받은 표시(차단 · Zone.Identifier)를 프로그램 폴더의 exe 들에서 지운다
// (zip 을 받아 풀면 윈도우가 모든 파일에 이 표시를 붙여 "차단 해제" 칸이 생긴다)
function unblockFolder() {

    const exe = process.env.PORTABLE_EXECUTABLE_FILE;

    if (process.platform !== 'win32' || !exe) {

        return;

    }

    const dir = path.dirname(exe);
    const files = [exe];

    try {

        for (const n of fs.readdirSync(path.join(dir, 'bin'))) {

            if (/\.exe$/i.test(n)) {

                files.push(path.join(dir, 'bin', n));

            }

        }

    } catch (e) {

        // bin 폴더가 없으면 exe 만

    }

    for (const f of files) {

        try {

            fs.unlinkSync(f + ':Zone.Identifier');
            writeLog('차단 표시 지움 ' + path.basename(f));

        } catch (e) {

            // 표시가 없거나 지울 수 없으면 그냥 둔다

        }

    }

}


// 켤 때: 지난 업데이트에서 남은 .old · .download 파일 지우기
function cleanUpdateLeftovers() {

    const exe = process.env.PORTABLE_EXECUTABLE_FILE;

    if (!exe) {

        return;

    }

    const dir = path.dirname(exe);
    let names = [];

    try {

        names = fs.readdirSync(dir);

    } catch (e) {

        return;

    }

    for (const n of names) {

        if (/\.exe\.(old|download)$/i.test(n)) {

            try {

                fs.unlinkSync(path.join(dir, n));
                writeLog('업데이트 남은 파일 지움 ' + n);

            } catch (e) {

                // 아직 잡혀 있으면 다음에 지운다

            }

        }

    }

}


// 새 exe 를 받아서, 프로그램이 끝난 뒤 바꿔 끼우고 다시 켠다
async function installUpdate(rel, latest) {

    const assets = rel.assets || [];
    const exeAsset = assets.find((a) => /^cocoNut-MP3.*\.exe$/i.test(a.name));
    const oldExe = process.env.PORTABLE_EXECUTABLE_FILE;
    const zip = assets.find((a) => /\.zip$/i.test(a.name));

    // 개발 중이거나 exe 가 릴리스에 없으면 예전처럼 브라우저로 받기
    if (process.platform !== 'win32' || !oldExe || !exeAsset) {

        shell.openExternal(zip ? zip.browser_download_url : rel.html_url);
        return;

    }

    const dir = path.dirname(oldExe);
    const newExe = path.join(dir, exeAsset.name);
    const part = newExe + '.download';

    try {

        updMsg('새 버전 받는 중... 0%');

        const res = await net.fetch(exeAsset.browser_download_url);

        if (!res.ok) {

            throw new Error('HTTP ' + res.status);

        }

        const total = Number(res.headers.get('content-length')) || exeAsset.size || 0;
        const out = fs.createWriteStream(part);
        const reader = res.body.getReader();
        let got = 0;
        let shown = -1;

        while (true) {

            const { done, value } = await reader.read();

            if (done) {

                break;

            }

            got += value.length;

            if (!out.write(Buffer.from(value))) {

                await new Promise((r) => out.once('drain', r));

            }

            const pct = total ? Math.floor(got * 100 / total) : 0;

            if (pct !== shown) {

                shown = pct;
                updMsg('새 버전 받는 중... ' + pct + '%');

                if (win && !win.isDestroyed()) {

                    win.setProgressBar(total ? got / total : 2);

                }

            }

        }

        await new Promise((r, j) => out.end((e) => (e ? j(e) : r())));

        if (total && got !== total) {

            throw new Error('받은 크기가 맞지 않음 ' + got + '/' + total);

        }

    } catch (e) {

        writeLog('업데이트 받기 실패 ' + e.message);

        try {

            fs.unlinkSync(part);

        } catch (x) {

            // 없으면 그만

        }

        if (win && !win.isDestroyed()) {

            win.setProgressBar(-1);

        }

        updMsg('');

        const r = await dialog.showMessageBox(win, {
            type: 'warning',
            title: '업데이트',
            message: '새 버전을 받지 못했습니다.',
            detail: e.message + '\n\n프로그램 폴더에 쓸 수 없으면 이런 일이 생깁니다. 브라우저로 직접 받을까요?',
            buttons: ['브라우저로 받기', '닫기'],
            defaultId: 0,
            cancelId: 1
        });

        if (r.response === 0) {

            shell.openExternal(zip ? zip.browser_download_url : rel.html_url);

        }

        return;

    }

    writeLog('업데이트 받음 ' + latest + ' → ' + newExe);
    updMsg('새 버전으로 바꾸고 다시 켭니다...');

    // 1) 켜져 있는 exe 도 이름은 바꿀 수 있다: 지금 exe 를 .old 로 비키고 새 exe 를 그 자리에 둔다
    if (swapNow(part, newExe, oldExe)) {

        try {

            const p = spawn(newExe, ['--wait-pid=' + process.pid], { detached: true, stdio: 'ignore', cwd: dir });

            p.on('error', (e) => writeLog('업데이트 새 exe 실행 실패 ' + e.message));
            p.unref();

        } catch (e) {

            writeLog('업데이트 새 exe 실행 실패 ' + e.message);

        }

        setTimeout(() => app.quit(), 600);
        return;

    }

    // 2) 이름을 못 바꾸면 (portable 실행기가 exe 를 잡고 있음):
    //    프로그램과 실행기가 끝나기를 기다렸다가 PowerShell 도우미가 파일을 바꾸고 다시 켠다.
    //    도우미는 WMI 로 띄운다 - 이 프로그램의 자식이 아니어야 실행기와 함께 꺼지지 않고,
    //    실행기도 도우미가 끝나기를 기다리지 않는다. 진행 상황은 log.txt 에 남긴다.
    const q = (v) => "'" + String(v).replace(/'/g, "''") + "'";
    const logFile = path.join(app.getPath('userData'), 'log.txt');
    const ps = [
        '$ErrorActionPreference = "SilentlyContinue"',
        '$log = ' + q(logFile),
        'function L($t) { Add-Content -LiteralPath $log -Value ((Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ") + " 업데이트(도우미) " + $t) -Encoding UTF8 }',
        '$src = ' + q(part),
        '$dst = ' + q(newExe),
        '$old = ' + q(oldExe),
        'L "시작"',
        // 안내 창: 꺼졌다 다시 켜질 때까지 화면 가운데에 "업데이트 중" 을 띄운다
        'Add-Type -AssemblyName System.Windows.Forms, System.Drawing',
        '$f = New-Object System.Windows.Forms.Form',
        '$f.FormBorderStyle = "None"; $f.StartPosition = "CenterScreen"; $f.TopMost = $true; $f.ShowInTaskbar = $true',
        '$f.Text = "cocoNut MP3 업데이트"; $f.Width = 420; $f.Height = 130; $f.BackColor = [System.Drawing.Color]::FromArgb(27, 23, 20)',
        '$t = New-Object System.Windows.Forms.Label',
        '$t.Text = "cocoNut MP3 업데이트"; $t.ForeColor = [System.Drawing.Color]::FromArgb(255, 177, 46); $t.Font = New-Object System.Drawing.Font("Malgun Gothic", 13, [System.Drawing.FontStyle]::Bold)',
        '$t.SetBounds(24, 16, 380, 30); $f.Controls.Add($t)',
        '$m = New-Object System.Windows.Forms.Label',
        '$m.ForeColor = [System.Drawing.Color]::FromArgb(235, 225, 210); $m.Font = New-Object System.Drawing.Font("Malgun Gothic", 10)',
        '$m.SetBounds(24, 50, 380, 24); $f.Controls.Add($m)',
        '$b = New-Object System.Windows.Forms.ProgressBar',
        '$b.Style = "Marquee"; $b.MarqueeAnimationSpeed = 30; $b.SetBounds(24, 86, 372, 14); $f.Controls.Add($b)',
        'function S($x) { $m.Text = $x; $f.Refresh(); [System.Windows.Forms.Application]::DoEvents() }',
        'function W($ms) { for ($j = 0; $j -lt $ms; $j += 100) { [System.Windows.Forms.Application]::DoEvents(); Start-Sleep -Milliseconds 100 } }',
        '$f.Show(); $f.Visible = $false; $f.Visible = $true; $f.Activate()',
        'S "프로그램이 꺼지기를 기다리는 중입니다..."',
        'for ($i = 0; $i -lt 200; $i++) { if (-not (Get-Process -Id ' + process.pid + ' -ErrorAction SilentlyContinue)) { break }; W 100 }',
        'S "새 버전으로 바꾸는 중입니다..."',
        '$ok = $false',
        '$e = ""',
        'for ($i = 0; $i -lt 120; $i++) { W 500; try { Copy-Item -LiteralPath $src -Destination $dst -Force -ErrorAction Stop; $ok = $true; break } catch { $e = $_.Exception.Message } }',
        'if ($ok) { Remove-Item -LiteralPath $src -Force; Unblock-File -LiteralPath $dst; L "바꿈" } else { L ("실패 " + $e) }',
        'if ($ok -and $old -ne $dst) { Remove-Item -LiteralPath $old -Force }',
        'W 300',
        'S "새 버전을 켜는 중입니다. 잠시만 기다려 주세요..."',
        'if (Test-Path -LiteralPath $dst) { Start-Process -FilePath $dst -WorkingDirectory (Split-Path $dst) } else { Start-Process -FilePath $old }',
        // 새 프로그램 창(또는 시작 화면)이 뜨면 안내 창을 닫는다. 최대 60초
        'for ($i = 0; $i -lt 300; $i++) { W 200; if (Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.ProcessName -like "cocoNut*" -and $_.MainWindowHandle -ne 0 }) { break } }',
        '$f.Close()',
        'L "다시 켬"'
    ].join('\r\n');

    const inner = 'powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -EncodedCommand ' + Buffer.from(ps, 'utf16le').toString('base64');

    // 바깥 PowerShell: WMI 로 도우미를 띄우고 바로 끝난다 (창 숨김)
    const outer = [
        '$si = New-CimInstance -ClassName Win32_ProcessStartup -Property @{ ShowWindow = [uint16]0 } -ClientOnly',
        '$r = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = ' + q(inner) + '; ProcessStartupInformation = $si }',
        'exit [int]$r.ReturnValue'
    ].join('\r\n');

    const launched = await new Promise((resolve) => {

        let p = null;

        try {

            p = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-EncodedCommand', Buffer.from(outer, 'utf16le').toString('base64')], { windowsHide: true });

        } catch (e) {

            writeLog('업데이트 도우미 실행 실패 ' + e.message);
            resolve(false);
            return;

        }

        const timer = setTimeout(() => {

            writeLog('업데이트 도우미 실행 시간 초과');
            resolve(false);

        }, 20000);

        p.on('error', (e) => {

            clearTimeout(timer);
            writeLog('업데이트 도우미 실행 실패 ' + e.message);
            resolve(false);

        });

        p.on('close', (code) => {

            clearTimeout(timer);
            writeLog('업데이트 도우미 띄움 (' + code + ')');
            resolve(code === 0);

        });

    });

    if (!launched) {

        updMsg('');
        dialog.showMessageBox(win, {
            type: 'warning',
            title: '업데이트',
            message: '새 버전은 받았지만 저절로 바꾸지 못했습니다.',
            detail: '프로그램을 끈 뒤, 같은 폴더의\n' + path.basename(part) + '\n파일 이름을 ' + path.basename(newExe) + ' 로 바꿔 주세요 (예전 파일은 지움).'
        });
        shell.showItemInFolder(part);
        return;

    }

    setTimeout(() => app.quit(), 600);

}


// ---------------------------------------------------------------
// yt-dlp 스스로 업데이트 (유튜브가 바뀌면 yt-dlp 도 자주 새로 나온다)
// 켤 때는 7일에 한 번만, 메뉴에서는 바로
// ---------------------------------------------------------------

function updateYtdlp(manual) {

    const week = 7 * 24 * 60 * 60 * 1000;

    if (!manual && settings.ytdlpChecked && Date.now() - settings.ytdlpChecked < week) {

        return;

    }

    let out = '';
    let p = null;
    let failed = false;

    try {

        p = spawn(binPath('yt-dlp'), ['-U'], { windowsHide: true });

    } catch (e) {

        writeLog('yt-dlp 업데이트 실행 실패 ' + e.message);
        return;

    }

    p.stdout.on('data', (d) => {

        out += d;

    });

    p.stderr.on('data', (d) => {

        out += d;

    });

    p.on('error', (e) => {

        failed = true;
        writeLog('yt-dlp 업데이트 실행 실패 ' + e.message);

        if (manual && win) {

            dialog.showMessageBox(win, { type: 'warning', title: 'yt-dlp 업데이트', message: 'yt-dlp 를 찾지 못했습니다.' });

        }

    });

    p.on('close', (code) => {

        // 실행조차 못 한 경우는 위(error)에서 이미 알렸다
        if (failed) {

            return;

        }

        writeLog('yt-dlp 업데이트 (' + code + ') ' + out.trim().replace(/\s+/g, ' ').slice(0, 300));

        if (code === 0) {

            saveSettings({ ytdlpChecked: Date.now() });

        }

        if (manual && win) {

            const text = /up to date/i.test(out) ? 'yt-dlp 는 이미 최신입니다.'
                : (/Updated yt-dlp|Updating to/i.test(out) ? 'yt-dlp 를 새 버전으로 바꿨습니다.' : 'yt-dlp 업데이트를 끝냈습니다.');

            dialog.showMessageBox(win, { type: code === 0 ? 'info' : 'warning', title: 'yt-dlp 업데이트', message: code === 0 ? text : 'yt-dlp 업데이트에 실패했습니다.', detail: out.trim().slice(-400) });

        }

    });

}


// ---------------------------------------------------------------

// 이름을 cocoNut MP3 로 바꿨어도 설정 · 재생목록은 예전 폴더를 그대로 쓴다
app.setPath('userData', path.join(app.getPath('appData'), 'CLAD & CO Boombox Player'));

// 버튼을 누르기 전에도 소리가 나도록 (자동 재생 허용)
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');


// ---------------------------------------------------------------
// 한 PC 에서 하나만 켜지도록
//   두 번째로 켜면 "이미 실행 중입니다" 그림 알림을 보여 주고 끝낸다
//   켜져 있던 쪽은 창을 앞으로 불러온다
//   업데이트로 새 exe 를 켤 때는 --wait-pid=<예전 번호> 를 받아 예전 것이 끝날 때까지 기다린다
// ---------------------------------------------------------------

function waitOldProcess() {

    const arg = process.argv.find((a) => a.startsWith('--wait-pid='));
    const pid = arg ? parseInt(arg.slice(11), 10) : 0;

    return new Promise((resolve) => {

        if (!pid) {

            resolve();

            return;

        }

        let n = 0;
        const t = setInterval(() => {

            let alive = true;

            try {

                process.kill(pid, 0);

            } catch (e) {

                alive = false;

            }

            n++;

            // 예전 것이 끝났거나 15초가 지나면 그만 기다린다
            if (!alive || n >= 150) {

                clearInterval(t);
                resolve();

            }

        }, 100);

    });

}


function showAlreadyRunning() {

    const box = new BrowserWindow({
        width: 460,
        height: 250,
        frame: false,
        transparent: true,
        resizable: false,
        alwaysOnTop: true,
        skipTaskbar: false,
        center: true,
        hasShadow: false,
        backgroundColor: '#00000000',
        title: 'cocoNut MP3',
        icon: path.join(__dirname, 'renderer', 'icon.png'),
        show: false,
        webPreferences: {
            contextIsolation: true,
            nodeIntegration: false
        }
    });

    box.setMenuBarVisibility(false);
    box.loadFile(path.join(__dirname, 'renderer', 'already', 'already.html'));
    box.once('ready-to-show', () => box.show());

    // F1 설명을 펼치면 창을 키운다
    box.on('page-title-updated', (e, title) => {

        e.preventDefault();
        box.setResizable(true);
        box.setSize(460, title === 'help' ? 340 : 250);
        box.setResizable(false);

    });

    box.on('closed', () => app.quit());

}


// cocoNut MP3 정보 창 (이름 · 버전 · 만든 곳 · 이메일)
let aboutWin = null;

function showAbout() {

    if (aboutWin && !aboutWin.isDestroyed()) {

        aboutWin.focus();

        return;

    }

    aboutWin = new BrowserWindow({
        parent: win,
        modal: true,
        width: 460,
        height: 390,
        frame: false,
        transparent: true,
        resizable: false,
        hasShadow: false,
        backgroundColor: '#00000000',
        title: 'cocoNut MP3 정보',
        show: false,
        webPreferences: {
            contextIsolation: true,
            nodeIntegration: false
        }
    });

    aboutWin.setMenuBarVisibility(false);
    aboutWin.loadFile(path.join(__dirname, 'renderer', 'about', 'about.html'), { query: { v: showVersion(app.getVersion()) } });
    aboutWin.once('ready-to-show', () => aboutWin.show());

    // 다른 창 · 브라우저는 열지 않는다
    aboutWin.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

    // 화면이 제목으로 알려 준다: copy:<이메일> → 복사, help / nohelp → F1 설명 펼치기 · 접기
    aboutWin.on('page-title-updated', (e, title) => {

        e.preventDefault();

        const m = /^copy:([^:]+@[^:]+):/.exec(title);

        if (m) {

            clipboard.writeText(m[1]);

            return;

        }

        if (title !== 'help' && title !== 'nohelp') {

            return;

        }

        aboutWin.setResizable(true);
        aboutWin.setSize(460, title === 'help' ? 500 : 390);
        aboutWin.setResizable(false);

    });

    aboutWin.on('closed', () => {

        aboutWin = null;

    });

}


function bringToFront() {

    if (!win || win.isDestroyed()) {

        return;

    }

    if (win.isMinimized()) {

        win.restore();

    }

    if (!win.isVisible()) {

        win.show();

    }

    win.focus();

}

let firstApp = true;

const lockReady = waitOldProcess().then(() => {

    firstApp = app.requestSingleInstanceLock();

    if (firstApp) {

        app.on('second-instance', () => bringToFront());

    }

});


app.whenReady().then(async () => {

    await lockReady;

    if (!firstApp) {

        showAlreadyRunning();

        return;

    }

    settings = loadSettings();

    // 소리 장치 이름(헤드폰 · 스피커)을 화면에서 읽을 수 있게 허용
    session.defaultSession.setPermissionCheckHandler(() => true);
    session.defaultSession.setPermissionRequestHandler((wc, perm, done) => done(true));

    registerYtProtocol();
    setupIpc();
    createWindow();

    // 켠 뒤 조금 있다가 새 버전 확인 (화면이 먼저 뜨도록)
    setTimeout(() => {

        cleanUpdateLeftovers();
        unblockFolder();
        checkUpdate(false);
        updateYtdlp(false);
        sendStats();
        watchAdsLocal();
        loadAds();

    }, 8000);

    // 켜 둔 채로 날짜가 바뀌어도 하루 한 번 보내도록 (6시간마다 확인)
    setInterval(sendStats, 6 * 3600 * 1000);
    setInterval(loadAds, 6 * 3600 * 1000);

});


app.on('window-all-closed', () => {

    app.quit();

});


// 끝낼 때 임시로 받아 둔 유튜브 소리 파일 지우기
app.on('will-quit', () => {

    // 두 번째로 켜졌다 끝나는 것은 켜져 있는 쪽의 임시 파일을 건드리지 않는다
    if (!firstApp) {

        return;

    }

    try {

        fs.rmSync(path.join(os.tmpdir(), 'coconut-mp3-cache'), { recursive: true, force: true });

    } catch (e) {

        // 지울 수 없으면 그냥 둔다

    }

});
