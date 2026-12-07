// ---------------------------------------------------------------
// cocoNut 광고 등록: 광고 목록을 읽고 GitHub 에 올리는 부분
//   데코데스크 관리자 창과 같은 방식
//   - 이 PC 의 git 과 GitHub 로그인으로 올린다 (토큰을 따로 만들지 않음)
//   - 저장소를 내 문서 폴더(userData/release)에 받아 두고 ads 폴더만 쓴다
//   - 광고 목록 ads/ads.json, 공지 한 줄 ads/notice.json, 소리 · 그림 ads/
//   - 소리 · 그림은 파일을 올려도 되고 https 주소를 넣어도 된다
// ---------------------------------------------------------------

const { BrowserWindow, ipcMain, dialog, shell, app } = require('electron');
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

const AD_ID = /^[a-z0-9_-]{1,40}$/;
const AD_FILE = /^[A-Za-z0-9._-]{1,80}$/;
const COLOR = /^#[0-9a-f]{3,8}$/i;
const MAX_AUDIO = 3 * 1024 * 1024;
const MAX_IMAGE = 1024 * 1024;
const KEEP = new Set(['ads.json', 'notice.json', 'README.md']);
const GIT_URL = 'https://git-scm.com/download/win';

let deps = null;
let adsWin = null;
let adsDirty = false;
let gitExe = '';


// 받아 둔 저장소 폴더와 그 안의 ads 폴더
function repoDir() {

    return path.join(app.getPath('userData'), 'release');

}


function adsPath(name) {

    return path.join(repoDir(), 'ads', name || '');

}


function repoUrl() {

    // 시험할 때만 다른 저장소를 쓸 수 있게 (평소에는 GitHub)
    return process.env.COCONUT_GIT_URL || ('https://github.com/' + deps.repo + '.git');

}


// git.exe 찾기: PATH → 기본 설치 폴더
function findGit() {

    if (gitExe) {

        return gitExe;

    }

    gitExe = 'git';

    if (process.platform === 'win32') {

        for (const base of [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Programs')]) {

            const p = base ? path.join(base, 'Git', 'cmd', 'git.exe') : '';

            if (p && fs.existsSync(p)) {

                gitExe = p;

                break;

            }

        }

    }

    return gitExe;

}


// git 실행. 실패하면 알아보기 쉬운 말로 바꿔서 알린다
function git(args, cwd) {

    return new Promise((resolve, reject) => {

        execFile(findGit(), args, { cwd: cwd || repoDir(), windowsHide: true, timeout: 180000, maxBuffer: 8 * 1024 * 1024 }, (err, so, se) => {

            if (!err) {

                resolve(String(so || '').trim());

                return;

            }

            const msg = String(se || err.message || '');
            const e = new Error(msg.trim().split('\n').slice(-3).join(' ').slice(0, 300));

            if (err.code === 'ENOENT') {

                e.message = '이 PC 에 git 이 없습니다. git 을 설치한 뒤 다시 켜 주세요';
                e.gitMissing = true;

            } else if (/Authentication failed|could not read Username|terminal prompts disabled|403|denied to/i.test(msg)) {

                e.message = 'GitHub 로그인이 되지 않았습니다. 저장할 때 뜨는 GitHub 로그인 창에서 hp7256 계정으로 로그인해 주세요';
                e.auth = true;

            } else if (/rejected|fetch first|non-fast-forward/i.test(msg)) {

                e.rejected = true;

            } else if (/Could not resolve host|unable to access|timed out/i.test(msg)) {

                e.message = 'GitHub 에 연결하지 못했습니다. 인터넷 연결을 확인해 주세요';

            }

            reject(e);

        });

    });

}


// 저장소를 최신으로 맞춘다. 처음이면 ads 폴더만 받는다
async function syncRepo() {

    const dir = repoDir();

    if (!fs.existsSync(path.join(dir, '.git'))) {

        fs.rmSync(dir, { recursive: true, force: true });
        fs.mkdirSync(path.dirname(dir), { recursive: true });
        await git(['clone', '--depth', '1', '--filter=blob:none', '--sparse', '--branch', 'main', repoUrl(), dir], path.dirname(dir));
        await git(['sparse-checkout', 'set', 'ads']);

    } else {

        await git(['remote', 'set-url', 'origin', repoUrl()]);
        await git(['fetch', '--depth', '1', 'origin', 'main']);
        await git(['reset', '--hard', 'origin/main']);
        await git(['clean', '-fd', '--', 'ads']);

    }

    fs.mkdirSync(adsPath(), { recursive: true });

}


function readJson(name) {

    try {

        return JSON.parse(fs.readFileSync(adsPath(name), 'utf8').replace(/^﻿/, ''));

    } catch (e) {

        return null;

    }

}


// 한국 날짜 · 시각으로 광고 이름 만들기 (ad-261207-153000)
function newId() {

    const t = new Date(Date.now() + 9 * 3600 * 1000).toISOString();

    return 'ad-' + t.slice(2, 4) + t.slice(5, 7) + t.slice(8, 10) + '-' + t.slice(11, 13) + t.slice(14, 16) + t.slice(17, 19);

}


// 소리 파일을 광고용 mp3 로 (60초까지, 128kbps)
function toMp3(src, out) {

    return new Promise((resolve, reject) => {

        execFile(deps.binPath('ffmpeg'), ['-y', '-hide_banner', '-loglevel', 'error', '-i', src, '-t', '60', '-vn', '-ac', '2', '-ar', '44100', '-b:a', '128k', out], { windowsHide: true }, (err, so, se) => {

            if (err) {

                reject(new Error('소리 파일을 mp3 로 바꾸지 못했습니다 ' + String(se || err.message).slice(0, 200)));

            } else {

                resolve(out);

            }

        });

    });

}


function isMedia(v) {

    return AD_FILE.test(v || '') || /^https:\/\/\S+$/i.test(v || '');

}


function int(v, def, lo, hi) {

    const n = parseInt(v, 10);

    return Math.max(lo, Math.min(hi, isNaN(n) ? def : n));

}


// 화면에서 받은 목록을 저장할 모양으로 정리
function cleanList(list) {

    const clean = {
        every: int(list.every, 3, 1, 50),
        gapMin: int(list.gapMin, 30, 0, 1440),
        seconds: int(list.seconds, 8, 3, 60),
        contact: String(list.contact || '').trim().slice(0, 80),
        ads: []
    };

    if (!clean.contact) {

        delete clean.contact;

    }

    for (const a of list.ads || []) {

        if (!AD_ID.test(a.id || '')) {

            continue;

        }

        const one = { id: a.id };

        for (const k of ['audio', 'image']) {

            if (isMedia(a[k])) {

                one[k] = String(a[k]).trim();

            }

        }

        for (const k of ['title', 'text', 'from', 'to']) {

            if (a[k]) {

                one[k] = String(a[k]).trim();

            }

        }

        if (/^https:\/\//i.test(a.link || '')) {

            one.link = String(a.link).trim();

        }

        for (const k of ['bg', 'color']) {

            if (COLOR.test(a[k] || '')) {

                one[k] = a[k];

            }

        }

        const w = int(a.weight, 1, 1, 100);

        if (w !== 1) {

            one.weight = w;

        }

        if (a.off) {

            one.off = true;

        }

        // 소리도 그림도 제목도 없으면 보여 줄 것이 없다
        if (one.audio || one.image || one.title) {

            clean.ads.push(one);

        }

    }

    return clean;

}


// 광고 목록 읽기 (없으면 빈 목록)
async function loadList() {

    await syncRepo();

    const data = readJson('ads.json') || {};
    const notice = readJson('notice.json') || {};

    return {
        list: {
            every: data.every || 3,
            gapMin: data.gapMin !== undefined ? data.gapMin : 30,
            seconds: data.seconds || 8,
            contact: data.contact || '',
            ads: Array.isArray(data.ads) ? data.ads : []
        },
        notice: { id: notice.id || '', text: notice.text || '', link: notice.link || '' }
    };

}


// 새로 고른 파일을 ads 폴더에 넣는다 (소리는 mp3 로)
async function putFiles(uploads) {

    for (const u of uploads || []) {

        if (!AD_FILE.test(u.name || '') || !fs.existsSync(u.path || '')) {

            throw new Error('파일을 찾을 수 없습니다: ' + (u.path || u.name));

        }

        const out = adsPath(u.name);

        if (u.kind === 'audio' && !/\.mp3$/i.test(u.path)) {

            await toMp3(u.path, out);

        } else {

            fs.copyFileSync(u.path, out);

        }

        const size = fs.statSync(out).size;

        if (u.kind === 'audio' && size > MAX_AUDIO) {

            throw new Error('광고 소리 파일이 너무 큽니다 (3MB 까지). 30초 안팎으로 줄여 주세요');

        }

        if (u.kind === 'image' && size > MAX_IMAGE) {

            throw new Error('광고 그림이 너무 큽니다 (1MB 까지). 작은 사진으로 바꿔 주세요');

        }

    }

}


// 목록 · 공지 · 파일을 ads 폴더에 쓰고, 안 쓰는 파일은 지운다
async function writeAll(clean, notice, uploads) {

    await putFiles(uploads);

    fs.writeFileSync(adsPath('ads.json'), JSON.stringify(clean, null, 4) + '\n', 'utf8');

    if (notice && String(notice.text || '').trim()) {

        const n = { id: notice.id || newId(), text: String(notice.text).trim().slice(0, 200) };

        if (/^https:\/\//i.test(notice.link || '')) {

            n.link = notice.link.trim();

        }

        fs.writeFileSync(adsPath('notice.json'), JSON.stringify(n, null, 4) + '\n', 'utf8');

    } else {

        fs.rmSync(adsPath('notice.json'), { force: true });

    }

    const used = new Set(KEEP);

    for (const a of clean.ads) {

        used.add(a.audio);
        used.add(a.image);

    }

    for (const f of fs.readdirSync(adsPath())) {

        if (!used.has(f) && fs.statSync(adsPath(f)).isFile()) {

            fs.rmSync(adsPath(f), { force: true });

        }

    }

}


// git 에 이름이 없으면 저장소 주인 이름으로 커밋
async function commitArgs() {

    let name = '';

    try {

        name = await git(['config', 'user.name']);

    } catch (e) {

        name = '';

    }

    if (name) {

        return ['commit'];

    }

    return ['-c', 'user.name=cocoNut AdManager', '-c', 'user.email=' + deps.repo.split('/')[0] + '@users.noreply.github.com', 'commit'];

}


// 저장: 최신으로 맞추고 → 쓰고 → 커밋 → 올리기. 그사이 다른 곳에서 올렸으면 한 번 더
async function saveList(list, notice, uploads) {

    const clean = cleanList(list);
    const names = clean.ads.map((a) => a.id + (a.off ? '(꺼짐)' : '')).join(', ') || '없음';

    for (let round = 1; round <= 2; round++) {

        await syncRepo();
        await writeAll(clean, notice, uploads);
        await git(['add', '--all', '--', 'ads']);

        if (!(await git(['status', '--porcelain', '--', 'ads']))) {

            return { ok: true, same: true };

        }

        await git((await commitArgs()).concat(['-q', '-m', '광고 목록 고침 (광고 등록): ' + names]));

        try {

            await git(['push', 'origin', 'HEAD:main']);

            return { ok: true };

        } catch (e) {

            if (!e.rejected || round === 2) {

                throw e;

            }

        }

    }

    return { ok: false, error: '올리지 못했습니다' };

}


function openAdsAdmin() {

    if (adsWin && !adsWin.isDestroyed()) {

        adsWin.show();
        adsWin.focus();

        return;

    }

    adsWin = new BrowserWindow({
        width: 920,
        height: 760,
        minWidth: 700,
        minHeight: 560,
        title: 'cocoNut MP3 광고 등록',
        backgroundColor: '#f6f1e8',
        autoHideMenuBar: true,
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false
        }
    });

    adsWin.setMenuBarVisibility(false);
    adsWin.loadFile(path.join(__dirname, 'renderer', 'ads.html'));
    adsWin.on('close', (e) => {

        if (!adsDirty) {

            return;

        }

        const r = dialog.showMessageBoxSync(adsWin, {
            type: 'question',
            buttons: ['닫기 (버리기)', '취소'],
            defaultId: 1,
            cancelId: 1,
            title: '광고 등록',
            message: '저장하지 않은 바뀐 곳이 있습니다. 그래도 닫을까요?'
        });

        if (r !== 0) {

            e.preventDefault();

        }

    });

    adsWin.on('closed', () => {

        adsWin = null;
        adsDirty = false;
        app.quit();

    });

}


function fail(err) {

    return { ok: false, error: err.message, gitMissing: !!err.gitMissing, auth: !!err.auth };

}


function setupAdsAdmin(d) {

    deps = d;

    // 예전 토큰 방식에서 남은 파일은 지운다
    fs.rmSync(path.join(app.getPath('userData'), 'ads-token.bin'), { force: true });

    ipcMain.handle('adm:load', async () => {

        try {

            const r = await loadList();

            return { ok: true, list: r.list, notice: r.notice, base: deps.localUrl(adsPath()) + '/' };

        } catch (err) {

            return fail(err);

        }

    });

    ipcMain.handle('adm:save', async (e, list, notice, uploads) => {

        try {

            return await saveList(list, notice, uploads);

        } catch (err) {

            return fail(err);

        }

    });

    ipcMain.handle('adm:pick', async (e, kind) => {

        const r = await dialog.showOpenDialog(adsWin, {
            title: kind === 'audio' ? '광고 소리 파일 고르기' : '광고 그림 고르기',
            properties: ['openFile'],
            filters: kind === 'audio'
                ? [{ name: '소리 (mp3, m4a, wav)', extensions: ['mp3', 'm4a', 'wav', 'aac', 'ogg', 'flac'] }]
                : [{ name: '그림 (jpg, png)', extensions: ['jpg', 'jpeg', 'png', 'webp', 'gif'] }]
        });

        if (r.canceled || !r.filePaths.length) {

            return null;

        }

        const p = r.filePaths[0];

        return { path: p, name: path.basename(p), size: fs.statSync(p).size, url: deps.localUrl(p) };

    });

    ipcMain.handle('adm:new-id', () => newId());

    ipcMain.on('adm:dirty', (e, on) => {

        adsDirty = !!on;

    });

    ipcMain.on('adm:link', (e, url) => {

        if (/^https:\/\/(github\.com|raw\.githubusercontent\.com|git-scm\.com)\//.test(url || '')) {

            shell.openExternal(url);

        }

    });

}


module.exports = { setupAdsAdmin, openAdsAdmin, GIT_URL };
