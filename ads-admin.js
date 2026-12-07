// ---------------------------------------------------------------
// 광고 등록 창 (주인 전용)
//   붐박스에서 Ctrl + Shift + A 로 연다
//   광고 목록은 저장소 main 의 ads/ads.json, 소리 · 그림은 ads/ 폴더
//   [저장하기] 를 누르면 GitHub 에 커밋 한 번으로 올린다 (Git Data API)
//   GitHub 토큰은 처음 한 번 넣으면 윈도우 암호화(safeStorage)로 저장해 둔다
// ---------------------------------------------------------------

const { BrowserWindow, ipcMain, dialog, net, safeStorage, shell, app } = require('electron');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFile } = require('child_process');

const AD_ID = /^[a-z0-9-]{1,30}$/;
const AD_FILE = /^[A-Za-z0-9._-]{1,80}$/;
const MAX_AUDIO = 3 * 1024 * 1024;
const MAX_IMAGE = 1024 * 1024;

let deps = null;
let adsWin = null;
let adsDirty = false;


function api() {

    // 시험할 때만 다른 주소를 쓸 수 있게 (평소에는 GitHub)
    return process.env.COCONUT_GH_API || 'https://api.github.com';

}


function tokenFile() {

    return path.join(app.getPath('userData'), 'ads-token.bin');

}


function readToken() {

    try {

        const buf = fs.readFileSync(tokenFile());

        if (safeStorage.isEncryptionAvailable()) {

            return safeStorage.decryptString(buf);

        }

        return buf.toString('utf8');

    } catch (e) {

        return '';

    }

}


function writeToken(tok) {

    const buf = safeStorage.isEncryptionAvailable() ? safeStorage.encryptString(tok) : Buffer.from(tok, 'utf8');

    fs.mkdirSync(path.dirname(tokenFile()), { recursive: true });
    fs.writeFileSync(tokenFile(), buf);

}


async function gh(method, url, body, tok) {

    const res = await net.fetch(api() + url, {
        method: method,
        headers: {
            'Accept': 'application/vnd.github+json',
            'Authorization': 'Bearer ' + (tok || readToken()),
            'Content-Type': 'application/json',
            'User-Agent': 'cocoNut-MP3-ads',
            'X-GitHub-Api-Version': '2022-11-28'
        },
        body: body ? JSON.stringify(body) : undefined
    });
    const text = await res.text();
    let data = null;

    try {

        data = text ? JSON.parse(text) : null;

    } catch (e) {

        data = null;

    }

    if (!res.ok) {

        const err = new Error((data && data.message) || ('HTTP ' + res.status));

        err.status = res.status;

        throw err;

    }

    return data;

}


// 한국 날짜 · 시각으로 광고 이름 만들기 (ad-261207-1530)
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


// 광고 목록 읽기 (없으면 빈 목록)
async function loadList() {

    const repo = deps.repo;

    try {

        const f = await gh('GET', '/repos/' + repo + '/contents/ads/ads.json?ref=main');
        const data = JSON.parse(Buffer.from(f.content, 'base64').toString('utf8'));

        return {
            every: data.every || 3,
            gapMin: data.gapMin !== undefined ? data.gapMin : 30,
            ads: Array.isArray(data.ads) ? data.ads : []
        };

    } catch (e) {

        if (e.status === 404) {

            return { every: 3, gapMin: 30, ads: [] };

        }

        throw e;

    }

}


// 저장: 새 파일 올리고, 안 쓰는 파일 지우고, ads.json 고치기를 커밋 한 번으로
async function saveList(list, uploads) {

    const repo = deps.repo;
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'coconut-ads-'));
    const files = [];

    try {

        // 1. 새로 고른 파일 준비 (소리는 mp3 로)
        for (const u of uploads || []) {

            if (!AD_FILE.test(u.name || '') || !fs.existsSync(u.path)) {

                throw new Error('파일을 찾을 수 없습니다: ' + (u.path || u.name));

            }

            let src = u.path;

            if (u.kind === 'audio' && !/\.mp3$/i.test(src)) {

                src = await toMp3(src, path.join(tmp, u.name));

            }

            const size = fs.statSync(src).size;

            if (u.kind === 'audio' && size > MAX_AUDIO) {

                throw new Error('광고 소리 파일이 너무 큽니다 (3MB 까지). 30초 안팎으로 줄여 주세요');

            }

            if (u.kind === 'image' && size > MAX_IMAGE) {

                throw new Error('광고 그림이 너무 큽니다 (1MB 까지). 작은 사진으로 바꿔 주세요');

            }

            files.push({ name: u.name, data: fs.readFileSync(src) });

        }

        // 2. 목록 정리
        const clean = {
            every: Math.max(1, Math.min(50, parseInt(list.every, 10) || 3)),
            gapMin: Math.max(0, Math.min(1440, parseInt(list.gapMin, 10) || 0)),
            ads: []
        };

        for (const a of list.ads || []) {

            if (!AD_ID.test(a.id || '') || !AD_FILE.test(a.audio || '')) {

                continue;

            }

            const one = { id: a.id, audio: a.audio };

            for (const k of ['image', 'title', 'text', 'link', 'from', 'to']) {

                if (a[k]) {

                    one[k] = String(a[k]);

                }

            }

            if (a.off) {

                one.off = true;

            }

            clean.ads.push(one);

        }

        const used = new Set(['ads.json', 'README.md']);

        for (const a of clean.ads) {

            used.add(a.audio);

            if (a.image) {

                used.add(a.image);

            }

        }

        // 3. 커밋 만들기
        const ref = await gh('GET', '/repos/' + repo + '/git/ref/heads/main');
        const head = ref.object.sha;
        const commit = await gh('GET', '/repos/' + repo + '/git/commits/' + head);
        const tree = await gh('GET', '/repos/' + repo + '/git/trees/' + commit.tree.sha + '?recursive=1');
        const entries = [];

        for (const f of files) {

            const blob = await gh('POST', '/repos/' + repo + '/git/blobs', { content: f.data.toString('base64'), encoding: 'base64' });

            entries.push({ path: 'ads/' + f.name, mode: '100644', type: 'blob', sha: blob.sha });

        }

        const json = JSON.stringify(clean, null, 4) + '\n';
        const jsonBlob = await gh('POST', '/repos/' + repo + '/git/blobs', { content: Buffer.from(json, 'utf8').toString('base64'), encoding: 'base64' });

        entries.push({ path: 'ads/ads.json', mode: '100644', type: 'blob', sha: jsonBlob.sha });

        for (const t of tree.tree || []) {

            const m = /^ads\/([^/]+)$/.exec(t.path);

            if (m && t.type === 'blob' && !used.has(m[1])) {

                entries.push({ path: t.path, mode: '100644', type: 'blob', sha: null });

            }

        }

        const newTree = await gh('POST', '/repos/' + repo + '/git/trees', { base_tree: commit.tree.sha, tree: entries });
        const names = clean.ads.map((a) => a.id + (a.off ? '(꺼짐)' : '')).join(', ') || '없음';
        const newCommit = await gh('POST', '/repos/' + repo + '/git/commits', {
            message: '광고 목록 고침 (광고 등록 창): ' + names,
            tree: newTree.sha,
            parents: [head]
        });

        await gh('PATCH', '/repos/' + repo + '/git/refs/heads/main', { sha: newCommit.sha });

        return { ok: true, list: clean };

    } finally {

        fs.rmSync(tmp, { recursive: true, force: true });

    }

}


function openAdsAdmin() {

    if (adsWin && !adsWin.isDestroyed()) {

        adsWin.show();
        adsWin.focus();

        return;

    }

    adsWin = new BrowserWindow({
        width: 900,
        height: 720,
        minWidth: 700,
        minHeight: 560,
        title: 'cocoNut MP3 광고 등록',
        backgroundColor: '#f6f1e8',
        autoHideMenuBar: true,
        webPreferences: {
            preload: path.join(__dirname, 'ads-admin-preload.js'),
            contextIsolation: true,
            nodeIntegration: false
        }
    });

    adsWin.setMenuBarVisibility(false);
    adsWin.loadFile(path.join(__dirname, 'renderer', 'admin', 'ads.html'));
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

    });

}


function setupAdsAdmin(d) {

    deps = d;

    ipcMain.on('adm:open', () => openAdsAdmin());

    ipcMain.handle('adm:token-has', () => !!readToken());

    ipcMain.handle('adm:token-set', async (e, tok) => {

        tok = String(tok || '').trim();

        if (!/^[A-Za-z0-9_]{20,255}$/.test(tok)) {

            return { ok: false, error: '토큰 모양이 아닙니다. 복사한 글자를 그대로 붙여 넣어 주세요' };

        }

        try {

            const r = await gh('GET', '/repos/' + deps.repo, null, tok);

            if (!r.permissions || !r.permissions.push) {

                return { ok: false, error: '이 토큰은 저장소에 쓸 권한이 없습니다. Contents 를 Read and write 로 만들어 주세요' };

            }

        } catch (err) {

            return { ok: false, error: '토큰을 확인하지 못했습니다 (' + err.message + ')' };

        }

        writeToken(tok);

        return { ok: true };

    });

    ipcMain.handle('adm:token-clear', () => {

        fs.rmSync(tokenFile(), { force: true });

        return true;

    });

    ipcMain.handle('adm:load', async () => {

        try {

            return { ok: true, list: await loadList(), base: 'https://raw.githubusercontent.com/' + deps.repo + '/main/ads/' };

        } catch (err) {

            return { ok: false, error: err.message, auth: err.status === 401 };

        }

    });

    ipcMain.handle('adm:save', async (e, list, uploads) => {

        try {

            return await saveList(list, uploads);

        } catch (err) {

            return { ok: false, error: err.message, auth: err.status === 401 };

        }

    });

    ipcMain.handle('adm:pick', async (e, kind) => {

        const r = await dialog.showOpenDialog(adsWin, {
            title: kind === 'audio' ? '광고 소리 파일 고르기' : '광고 그림 고르기',
            properties: ['openFile'],
            filters: kind === 'audio'
                ? [{ name: '소리 (mp3, m4a, wav)', extensions: ['mp3', 'm4a', 'wav', 'aac', 'ogg', 'flac'] }]
                : [{ name: '그림 (jpg, png)', extensions: ['jpg', 'jpeg', 'png', 'webp'] }]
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

        if (/^https:\/\/(github\.com|raw\.githubusercontent\.com)\//.test(url || '')) {

            shell.openExternal(url);

        }

    });

}


module.exports = { setupAdsAdmin, openAdsAdmin };
