// 안드로이드용 가사
// PC 의 lyrics.js 와 같은 규칙 (한쪽을 고치면 다른 쪽도 같이 고칠 것).
// 음악 파일은 앱의 /media 주소로 필요한 부분만 읽고, 저장 · 파일 고르기 · 인터넷은 Kotlin(Bridge.kt) 이 맡는다.

(function () {

const A = window.Android;
const call = window.__androidCall;
const LRCLIB = 'https://lrclib.net/api/search';
const TAG_MAX = 32 * 1024 * 1024;       // 앨범 그림이 큰 파일도 읽되, 망가진 크기 값에 끌려가지 않게


// PC(Node)의 Buffer 가 하던 일 중 여기서 쓰는 것만
class Buf extends Uint8Array {

    static alloc(n) {

        return new Buf(n);

    }


    static concat(list) {

        const out = new Buf(list.reduce((n, x) => n + x.length, 0));
        let p = 0;

        for (const x of list) {

            out.set(x, p);
            p += x.length;

        }

        return out;

    }


    view() {

        return new DataView(this.buffer, this.byteOffset, this.byteLength);

    }


    readUInt32BE(p) {

        return this.view().getUint32(p);

    }


    readUInt32LE(p) {

        return this.view().getUint32(p, true);

    }


    readBigUInt64BE(p) {

        return this.view().getBigUint64(p);

    }


    // 3바이트 크기 값에만 쓴다
    readUIntBE(p) {

        return (this[p] << 16) | (this[p + 1] << 8) | this[p + 2];

    }


    toString(enc, from, to) {

        const b = this.subarray(from || 0, to === undefined ? this.length : to);

        if (enc !== 'latin1') {

            return new TextDecoder('utf-8', { ignoreBOM: true }).decode(b);

        }

        let s = '';

        for (let i = 0; i < b.length; i++) {

            s += String.fromCharCode(b[i]);

        }

        return s;

    }


    // 글자(latin1)가 처음 나오는 자리
    indexOf(mark) {

        for (let i = 0; i + mark.length <= this.length; i++) {

            let k = 0;

            while (k < mark.length && this[i + k] === mark.charCodeAt(k)) {

                k++;

            }

            if (k === mark.length) {

                return i;

            }

        }

        return -1;

    }

}


// ---------------------------------------------------------------
// 글자 풀기 (UTF-8 · UTF-16 · 옛 한글 CP949)
// ---------------------------------------------------------------

function tryDecode(name, buf) {

    try {

        return new TextDecoder(name, { fatal: true }).decode(buf);

    } catch (e) {

        return null;

    }

}


function decodeText(buf) {

    if (buf[0] === 0xFF && buf[1] === 0xFE) {

        return new TextDecoder('utf-16le').decode(buf);

    }

    if (buf[0] === 0xFE && buf[1] === 0xFF) {

        return new TextDecoder('utf-16be').decode(buf);

    }

    for (const name of ['utf-8', 'euc-kr']) {

        const s = tryDecode(name, buf);

        if (s !== null) {

            return s;

        }

    }

    return buf.toString('latin1');

}


// ---------------------------------------------------------------
// LRC 읽기: [분:초.소수] 가사
// 시간이 하나도 없으면 synced = false (줄만 보여 준다)
// ---------------------------------------------------------------

function parseLrc(text) {

    const timed = [];
    const plain = [];
    let shift = 0;

    for (const raw of String(text || '').replace(/^\uFEFF/, '').replace(/\0/g, '').split(/\r\n|\r|\n/)) {

        const off = /^\s*\[offset:\s*([+-]?\d+)\s*\]/i.exec(raw);

        if (off) {

            shift = parseInt(off[1], 10) / 1000;

            continue;

        }

        // [ar:가수] [ti:제목] 같은 설명 줄은 뺀다
        if (/^\s*\[(ar|ti|al|au|by|re|ve|la|lr|length|tool|id)\s*:[^\]]*\]\s*$/i.test(raw)) {

            continue;

        }

        const times = [];
        let rest = raw.trim();
        let m = /^\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]\s*/.exec(rest);

        while (m) {

            times.push(parseInt(m[1], 10) * 60 + parseInt(m[2], 10) + (m[3] ? parseFloat('0.' + m[3]) : 0));
            rest = rest.slice(m[0].length);
            m = /^\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]\s*/.exec(rest);

        }

        // 낱말마다 붙은 시간 <00:12.34> 은 지운다
        const line = rest.replace(/<\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?>/g, '').trim();

        for (const t of times) {

            timed.push({ t: t, text: line });

        }

        plain.push({ t: -1, text: line });

    }

    if (timed.length) {

        // offset 이 + 이면 가사가 그만큼 빨리 나온다
        for (const x of timed) {

            x.t = Math.max(0, x.t - shift);

        }

        timed.sort((a, b) => a.t - b.t);

        return { synced: true, lines: timed };

    }

    while (plain.length && !plain[0].text) {

        plain.shift();

    }

    while (plain.length && !plain[plain.length - 1].text) {

        plain.pop();

    }

    return { synced: false, lines: plain };

}


function toLrc(lines) {

    return lines.map((x) => {

        const cs = Math.round(x.t * 100);
        const p2 = (n) => String(n).padStart(2, '0');

        return '[' + p2(Math.floor(cs / 6000)) + ':' + p2(Math.floor(cs / 100) % 60) + '.' + p2(cs % 100) + ']' + x.text;

    }).join('\n');

}


// ---------------------------------------------------------------
// 음악 파일 안의 제목 · 가수 · 가사
// 결과: { title, artist, synced(LRC 글), plain }
// ---------------------------------------------------------------

async function readAt(url, pos, len) {

    if (len <= 0) {

        return Buf.alloc(0);

    }

    const res = await fetch(url, { headers: { Range: 'bytes=' + pos + '-' + (pos + len - 1) } });

    // 부분 읽기가 안 되는 파일은 통째로 받지 않고 가사 없음으로 본다
    if (res.status !== 206) {

        if (res.body) {

            res.body.cancel();

        }

        return Buf.alloc(0);

    }

    return new Buf(await res.arrayBuffer());

}


function id3Text(enc, buf) {

    if (enc === 1) {

        return new TextDecoder(buf[0] === 0xFE && buf[1] === 0xFF ? 'utf-16be' : 'utf-16le').decode(buf);

    }

    if (enc === 2) {

        return new TextDecoder('utf-16be').decode(buf);

    }

    // 0 은 원래 latin1 이지만 옛 한글 MP3 는 여기에 CP949 를 넣었다
    return decodeText(buf);

}


// 끝 표시(0)까지의 길이와 그다음 자리
function id3End(enc, buf, from) {

    const wide = enc === 1 || enc === 2;

    for (let i = from; i < buf.length; i += wide ? 2 : 1) {

        if (buf[i] === 0 && (!wide || buf[i + 1] === 0)) {

            return { end: i, next: i + (wide ? 2 : 1) };

        }

    }

    return { end: buf.length, next: buf.length };

}


function unsync(buf) {

    const out = Buf.alloc(buf.length);
    let n = 0;

    for (let i = 0; i < buf.length; i++) {

        out[n++] = buf[i];

        if (buf[i] === 0xFF && buf[i + 1] === 0) {

            i++;

        }

    }

    return out.subarray(0, n);

}


function syncsafe(b, i) {

    return ((b[i] & 127) << 21) | ((b[i + 1] & 127) << 14) | ((b[i + 2] & 127) << 7) | (b[i + 3] & 127);

}


// 시간이 든 가사 (SYLT): 낱말 단위로 잘린 것은 줄바꿈 기준으로 이어 붙인다
function id3Synced(d) {

    const enc = d[0];
    const lines = [];

    // 시간 단위가 밀리초(2)인 것만
    if (d[4] !== 2) {

        return '';

    }

    let p = id3End(enc, d, 6).next;
    let byLine = false;

    while (p < d.length) {

        const e = id3End(enc, d, p);

        if (e.next + 4 > d.length) {

            break;

        }

        const text = id3Text(enc, d.subarray(p, e.end)).replace(/^\uFEFF/, '');

        byLine = byLine || /[\r\n]/.test(text);
        lines.push({ t: d.readUInt32BE(e.next) / 1000, text: text });
        p = e.next + 4;

    }

    if (!byLine) {

        return toLrc(lines.map((x) => ({ t: x.t, text: x.text.trim() })));

    }

    const out = [];

    for (const x of lines) {

        if (!out.length || /^[\r\n]/.test(x.text) || out[out.length - 1].done) {

            out.push({ t: x.t, text: '' });

        }

        const last = out[out.length - 1];

        last.text += x.text.replace(/[\r\n]+/g, '');
        last.done = /[\r\n]$/.test(x.text);

    }

    return toLrc(out.map((x) => ({ t: x.t, text: x.text.trim() })));

}


async function readId3(url, pos) {

    const out = {};
    const h = await readAt(url, pos, 10);

    if (h.length < 10 || h.toString('latin1', 0, 3) !== 'ID3') {

        return out;

    }

    const ver = h[3];
    const flags = h[5];
    let b = await readAt(url, pos + 10, Math.min(TAG_MAX, syncsafe(h, 6)));

    if ((flags & 0x80) && ver < 4) {

        b = unsync(b);

    }

    let p = 0;

    // 덧붙은 머리(extended header) 건너뛰기
    if ((flags & 0x40) && ver >= 3 && b.length >= 4) {

        p = ver === 4 ? syncsafe(b, 0) : b.readUInt32BE(0) + 4;

    }

    const idLen = ver === 2 ? 3 : 4;
    const headLen = ver === 2 ? 6 : 10;

    while (p + headLen < b.length && b[p] !== 0) {

        const id = b.toString('latin1', p, p + idLen);
        let size = 0;

        if (ver === 2) {

            size = b.readUIntBE(p + 3, 3);

        } else if (ver === 4) {

            size = syncsafe(b, p + 4);

        } else {

            size = b.readUInt32BE(p + 4);

        }

        const f2 = ver === 2 ? 0 : b[p + 9];

        p += headLen;

        let d = b.subarray(p, p + size);

        p += size;

        // 2.4: 조각마다 붙는 길이 표시와 끼워 넣은 0
        if (ver === 4 && (f2 & 0x01)) {

            d = d.subarray(4);

        }

        if (ver === 4 && ((f2 & 0x02) || (flags & 0x80))) {

            d = unsync(d);

        }

        // 압축되거나 잠긴 조각은 읽지 않는다
        if (d.length < 2 || (ver === 4 && (f2 & 0x0C)) || (ver === 3 && (f2 & 0xC0))) {

            continue;

        }

        if (id === 'TIT2' || id === 'TT2') {

            out.title = clean(id3Text(d[0], d.subarray(1)));

        } else if (id === 'TPE1' || id === 'TP1') {

            out.artist = clean(id3Text(d[0], d.subarray(1)));

        } else if ((id === 'USLT' || id === 'ULT') && !out.plain) {

            out.plain = id3Text(d[0], d.subarray(id3End(d[0], d, 4).next));

        } else if ((id === 'SYLT' || id === 'SLT') && !out.synced) {

            out.synced = id3Synced(d);

        }

    }

    return out;

}


function clean(s) {

    return String(s || '').replace(/^\uFEFF/, '').replace(/\0+$/, '').replace(/\0/g, ', ').trim();

}


// FLAC · OGG 의 설명 칸 (이름=값)
function vorbisComment(b) {

    const out = {};

    if (b.length < 8) {

        return out;

    }

    let p = 4 + b.readUInt32LE(0);

    if (p + 4 > b.length) {

        return out;

    }

    let n = b.readUInt32LE(p);

    p += 4;

    while (n-- > 0 && p + 4 <= b.length) {

        const len = b.readUInt32LE(p);
        const s = b.toString('utf8', p + 4, Math.min(b.length, p + 4 + len));
        const eq = s.indexOf('=');
        const key = s.slice(0, eq).toUpperCase();
        const val = s.slice(eq + 1);

        p += 4 + len;

        if (key === 'TITLE') {

            out.title = clean(val);

        } else if (key === 'ARTIST') {

            out.artist = out.artist || clean(val);

        } else if (key === 'SYNCEDLYRICS') {

            out.synced = val;

        } else if (key === 'LYRICS' || key === 'UNSYNCEDLYRICS' || key === 'UNSYNCED LYRICS') {

            out.plain = out.plain || val;

        }

    }

    return out;

}


async function readFlac(url) {

    let p = 4;

    for (let i = 0; i < 128; i++) {

        const h = await readAt(url, p, 4);

        if (h.length < 4) {

            break;

        }

        const size = h.readUIntBE(1, 3);

        if ((h[0] & 127) === 4) {

            return vorbisComment(await readAt(url, p + 4, size));

        }

        if (h[0] & 128) {

            break;

        }

        p += 4 + size;

    }

    return {};

}


async function readOgg(url) {

    // 앞쪽 페이지들을 이어 붙여 설명 칸을 찾는다
    const b = await readAt(url, 0, 2 * 1024 * 1024);
    const parts = [];
    let p = 0;

    while (p + 27 < b.length && b.toString('latin1', p, p + 4) === 'OggS') {

        const segs = b[p + 26];
        let size = 0;

        for (let i = 0; i < segs; i++) {

            size += b[p + 27 + i];

        }

        parts.push(b.subarray(p + 27 + segs, p + 27 + segs + size));
        p += 27 + segs + size;

    }

    const all = Buf.concat(parts);

    for (const mark of ['\x03vorbis', 'OpusTags']) {

        const at = all.indexOf(mark, 0, 'latin1');

        if (at >= 0) {

            return vorbisComment(all.subarray(at + mark.length));

        }

    }

    return {};

}


// M4A: moov → udta → meta → ilst 안의 제목 · 가수 · 가사
async function readM4a(url, size) {

    const out = {};

    async function walk(pos, end, depth) {

        while (pos + 8 <= end) {

            const h = await readAt(url, pos, 16);

            if (h.length < 8) {

                return;

            }

            const id = h.toString('latin1', 4, 8);
            let len = h.readUInt32BE(0);
            let head = 8;

            if (len === 1 && h.length === 16) {

                len = Number(h.readBigUInt64BE(8));
                head = 16;

            } else if (len === 0) {

                len = end - pos;

            }

            if (len < head) {

                return;

            }

            const stop = Math.min(end, pos + len);

            if (id === ['moov', 'udta', 'meta', 'ilst'][depth]) {

                await walk(pos + head + (id === 'meta' ? 4 : 0), stop, depth + 1);

            } else if (depth === 4 && ['\xA9nam', '\xA9ART', '\xA9lyr'].includes(id)) {

                // 안에 data 칸이 하나: 길이 4 + 'data' 4 + 종류 4 + 언어 4 + 글자
                const s = (await readAt(url, pos + head + 16, Math.min(TAG_MAX, stop - pos - head - 16))).toString('utf8');

                if (id === '\xA9nam') {

                    out.title = clean(s);

                } else if (id === '\xA9ART') {

                    out.artist = clean(s);

                } else {

                    out.plain = s;

                }

            }

            pos += len;

        }

    }

    await walk(0, size, 0);

    return out;

}


async function readWav(url, size) {

    let p = 12;

    while (p + 8 <= size) {

        const h = await readAt(url, p, 8);

        if (h.length < 8) {

            break;

        }

        if (h.toString('latin1', 0, 4).toLowerCase() === 'id3 ') {

            return readId3(url, p + 8);

        }

        const len = h.readUInt32LE(4);

        p += 8 + len + (len % 2);

    }

    return {};

}


async function readTags(url) {

    try {

        // 앞 12 글자로 종류를 보고, 전체 크기는 답 머리(Content-Range)에서 얻는다
        const res = await fetch(url, { headers: { Range: 'bytes=0-11' } });

        if (res.status !== 206) {

            if (res.body) {

                res.body.cancel();

            }

            return {};

        }

        const size = parseInt((res.headers.get('Content-Range') || '').split('/')[1], 10) || 0;
        const h = new Buf(await res.arrayBuffer());
        const four = h.toString('latin1', 0, 4);

        if (four.startsWith('ID3')) {

            return await readId3(url, 0);

        }

        if (four === 'fLaC') {

            return await readFlac(url);

        }

        if (four === 'OggS') {

            return await readOgg(url);

        }

        if (four === 'RIFF') {

            return await readWav(url, size);

        }

        if (h.toString('latin1', 4, 8) === 'ftyp') {

            return await readM4a(url, size);

        }

    } catch (e) {

        // 읽지 못하면 가사 없음으로 본다

    }

    return {};

}


// ---------------------------------------------------------------
// 인터넷에서 찾기 (LRCLIB: 가입 · 열쇠 없이 쓰는 공개 가사 저장소)
// ---------------------------------------------------------------

// 파일 이름 · 영상 제목에서 가수와 제목 짐작
function guessSong(name, tags) {

    if (tags && tags.title) {

        return { title: tags.title, artist: tags.artist || '' };

    }

    let s = String(name || '').replace(/\.(mp3|wav|flac|ogg|m4a)$/i, '');

    // [MV], 【가사】, (Official Video) 같은 꼬리말과 앞의 곡 번호
    s = s.replace(/\[[^\]]*\]|【[^】]*】/g, ' ');
    s = s.replace(/\([^)]*(official|video|audio|lyric|m\/?v|live|visualizer|가사|뮤직비디오|자막|라이브)[^)]*\)/gi, ' ');
    s = s.replace(/\b(official\s+)?(music\s+video|lyrics?\s+video|m\/v|mv|official\s+(audio|video))\b/gi, ' ');
    s = s.replace(/^\s*\d{1,3}\s*[.)_-]\s*/, '');

    const m = /^(.+?)(?:\s+[-–—_|]\s*|[-–—_|]\s+|_)(.+)$/.exec(s.trim());
    const tidy = (x) => x.replace(/["'“”‘’]/g, '').replace(/\s+/g, ' ').trim();

    if (m) {

        return { artist: tidy(m[1]), title: tidy(m[2]) };

    }

    return { artist: '', title: tidy(s) };

}


// 찾은 결과 차례: 시간이 든 가사 먼저, 그다음 곡 길이가 비슷한 것
function rankResults(rows, len) {

    const seen = new Set();
    const out = [];

    for (const x of Array.isArray(rows) ? rows : []) {

        const text = x && (x.syncedLyrics || x.plainLyrics);

        if (!text || seen.has(text)) {

            continue;

        }

        seen.add(text);
        out.push({ title: x.trackName || '', artist: x.artistName || '', len: Number(x.duration) || 0, synced: !!x.syncedLyrics, text: text });

    }

    const far = (x) => (len > 0 && x.len > 0 ? Math.abs(x.len - len) : 0);

    return out.sort((a, b) => (b.synced - a.synced) || (far(a) - far(b))).slice(0, 10);

}


async function searchLyrics(track) {

    const g = guessSong(track.name, track.path ? await readTags(A.mediaUrl(track.path)) : null);

    if (!g.title) {

        return { ok: true, list: [] };

    }

    const bare = (s) => s.replace(/\([^)]*\)|[-_]/g, ' ').replace(/\s+/g, ' ').trim() || s;
    const asks = [];

    if (g.artist) {

        asks.push({ track_name: g.title, artist_name: g.artist });
        asks.push({ q: bare(g.artist) + ' ' + bare(g.title) });

    } else {

        asks.push({ q: g.title });
        asks.push({ q: bare(g.title) });

    }

    const done = new Set();

    for (const a of asks) {

        const url = LRCLIB + '?' + new URLSearchParams(a).toString();

        if (done.has(url)) {

            continue;

        }

        done.add(url);

        // 다른 사이트는 화면에서 바로 못 부르므로 앱(Kotlin)이 받아 준다
        const text = await call('lyricsFetch', url);

        if (!text) {

            throw new Error('연결 실패');

        }

        const list = rankResults(JSON.parse(text), track.len);

        if (list.length) {

            return { ok: true, list: list };

        }

    }

    return { ok: true, list: [] };

}


// ---------------------------------------------------------------
// window.api 의 가사 기능 (PC 의 preload.js · main.js 와 같은 이름 · 같은 결과)
// ---------------------------------------------------------------

function keyOf(track) {

    return track.path || track.link || track.name || '';

}


// Kotlin 이 준 파일 내용(base64) → 글자
function fromBase64(s) {

    return s ? decodeText(Buf.from(atob(s), (c) => c.charCodeAt(0))) : '';

}


async function readSaved(track) {

    try {

        return JSON.parse(await call('lyricsLoad', keyOf(track))) || {};

    } catch (e) {

        return {};

    }

}


// text 를 비우면 고른 가사를 지우고, 맞춘 시간이 0 이고 가사도 없으면 파일까지 지운다
async function writeSaved(track, data) {

    const d = Object.assign(await readSaved(track), data);

    return call('lyricsStore', keyOf(track), d.text || d.offset ? JSON.stringify(d) : '');

}


async function getLyrics(track) {

    const saved = await readSaved(track);
    const offset = Number(saved.offset) || 0;

    const pack = (text, source, own) => {

        const r = parseLrc(text);

        return r.lines.length ? { ok: true, synced: r.synced, lines: r.lines, source: source, own: !!own, offset: offset } : null;

    };

    let r = saved.text ? pack(saved.text, saved.source || '고른 가사', true) : null;

    if (!r && track.path) {

        r = pack(fromBase64(await call('lyricsBeside', track.path, '.lrc')), '가사 파일 (.lrc)');

        if (!r) {

            const tags = await readTags(A.mediaUrl(track.path));

            r = pack(tags.synced, '음악 파일 안의 가사') || pack(tags.plain, '음악 파일 안의 가사');

        }

        r = r || pack(fromBase64(await call('lyricsBeside', track.path, '.txt')), '가사 파일 (.txt)');

    }

    return r || { ok: false, offset: offset };

}


Object.assign(window.api, {

    lyricsGet: getLyrics,

    lyricsSearch: async (track) => {

        try {

            return await searchLyrics(track);

        } catch (e) {

            call('log', '가사 찾기 실패: ' + e.message);

            return { ok: false, error: '가사 서버에 연결하지 못했습니다. 잠시 뒤 다시 눌러 주세요' };

        }

    },

    lyricsSave: writeSaved,

    lyricsPick: async (track) => {

        const f = await call('lyricsPick');

        if (!f) {

            return { canceled: true };

        }

        const text = f.data ? fromBase64(f.data) : '';

        if (!parseLrc(text).lines.length) {

            return { ok: false, error: f.error || '가사가 들어 있지 않은 파일입니다' };

        }

        await writeSaved(track, { text: text, source: '고른 파일 · ' + f.name });

        return { ok: true };

    }

});

})();
