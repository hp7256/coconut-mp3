// ---------------------------------------------------------------
// 광고 등록 창 화면
//   화면 셋: start (GitHub 에서 받는 중 · git 안내), list (광고 목록), edit (광고 추가 · 고치기)
//   F1 을 누르면 지금 화면의 설명이 열린다
// ---------------------------------------------------------------

(function () {

    const GIT_URL = 'https://git-scm.com/download/win';
    const STATS_URL = 'https://github.com/hp7256/coconut-mp3/releases/tag/stats';
    const AD_FILE = /^[A-Za-z0-9._-]{1,80}$/;

    const ui = { screen: document.getElementById('screen'), status: document.getElementById('status') };
    const state = {
        view: 'start',
        list: { every: 3, gapMin: 30, seconds: 8, contact: '', ads: [] },
        notice: { id: '', text: '', link: '' },
        base: '',
        uploads: {},        // 새로 고른 파일: 파일 이름 → { path, kind, url, orig }
        dirty: false,
        editing: null,      // 고치는 중인 광고 (복사본)
        editIndex: -1,
        busy: false,
        error: null         // 처음 받기에 실패했을 때 { text, gitMissing, auth }
    };
    const player = new Audio();


    function esc(s) {

        return String(s === undefined || s === null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

    }


    function say(text, err) {

        ui.status.textContent = text || '';
        ui.status.className = err ? 'err' : '';

    }


    function today() {

        return new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);

    }


    function isUrl(v) {

        return /^https:\/\/\S+$/i.test(v || '');

    }


    // 광고 파일 주소: https 주소면 그대로, 새로 고른 파일이면 내 PC, 아니면 받아 둔 저장소
    function fileUrl(name) {

        if (!name) {

            return '';

        }

        if (isUrl(name)) {

            return name;

        }

        if (state.uploads[name]) {

            return state.uploads[name].url;

        }

        return state.base + encodeURIComponent(name);

    }


    function shown(name) {

        if (state.uploads[name]) {

            return state.uploads[name].orig + ' (새 파일)';

        }

        return name;

    }


    function adState(a) {

        if (a.off) {

            return '<span class="tag off">꺼짐</span>';

        }

        if (a.to && a.to < today()) {

            return '<span class="tag end">기간 끝</span>';

        }

        if (a.from && a.from > today()) {

            return '<span class="tag end">' + esc(a.from) + ' 부터</span>';

        }

        return '<span class="tag">나오는 중</span>';

    }


    function stopPreview() {

        player.pause();
        player.removeAttribute('src');

    }


    function preview(name) {

        stopPreview();

        if (!name) {

            say('이 광고는 소리 없이 카드만 나옵니다');

            return;

        }

        player.src = fileUrl(name);
        player.play().catch(() => say('소리를 틀지 못했습니다. 주소가 mp3 파일을 바로 가리키는지 확인해 주세요', true));

    }


    function changed() {

        state.dirty = true;

    }


    // -----------------------------------------------------------
    // 화면: 처음 받기 (진행 중 · git 없음 · 연결 실패)
    // -----------------------------------------------------------

    function drawStart() {

        const e = state.error;

        if (!e) {

            ui.screen.innerHTML = '<div class="box"><h2>GitHub 에서 광고 목록을 받는 중...</h2>'
                + '<p class="file">처음 켤 때는 저장소의 ads 폴더만 이 PC 에 받아 둡니다. 다음부터는 바뀐 것만 받아 빠릅니다.</p></div>';

            return;

        }

        let body = '<p>' + esc(e.text) + '</p>';

        if (e.gitMissing) {

            body += '<ol>'
                + '<li>아래 <b>[git 받는 곳 열기]</b> 를 누르고 <b>64-bit Git for Windows Setup</b> 을 받습니다.</li>'
                + '<li>설치는 모두 <b>Next</b> 만 눌러 기본값으로 끝냅니다 (GitHub 로그인 도우미가 같이 깔립니다).</li>'
                + '<li>이 프로그램을 껐다 다시 켭니다.</li>'
                + '</ol>'
                + '<div class="row" style="margin-top:14px"><button class="main" id="gitdl">git 받는 곳 열기</button><button id="retry">다시 해 보기</button></div>';

        } else {

            body += '<div class="row" style="margin-top:14px"><button class="main" id="retry">다시 해 보기</button></div>';

        }

        ui.screen.innerHTML = '<div class="box"><h2>광고 목록을 받지 못했습니다</h2>' + body + '</div>';

        if (e.gitMissing) {

            document.getElementById('gitdl').onclick = () => window.adm.link(GIT_URL);

        }

        document.getElementById('retry').onclick = () => reload();

    }


    // -----------------------------------------------------------
    // 화면: 광고 목록
    // -----------------------------------------------------------

    function drawList() {

        const L = state.list;
        const N = state.notice;
        let rows = '';

        L.ads.forEach((a, i) => {

            const thumb = a.image
                ? '<img class="thumb" src="' + esc(fileUrl(a.image)) + '">'
                : '<div class="thumb" style="background:' + esc(a.bg || '#4a2e1c') + '"></div>';
            const kind = a.audio ? '소리 + 카드' : '카드만';

            rows += '<tr>'
                + '<td>' + thumb + '</td>'
                + '<td><b>' + esc(a.title || a.id) + '</b><br><span class="file">' + esc(a.text || '') + '</span></td>'
                + '<td class="file">' + kind + '<br>비율 ' + esc(a.weight || 1) + '</td>'
                + '<td class="file">' + esc(a.from || '처음부터') + '<br>~ ' + esc(a.to || '계속') + '</td>'
                + '<td>' + adState(a) + '</td>'
                + '<td style="white-space:nowrap">'
                + '<button class="small" data-act="play" data-i="' + i + '">미리 듣기</button> '
                + '<button class="small" data-act="edit" data-i="' + i + '">고치기</button> '
                + '<button class="small" data-act="off" data-i="' + i + '">' + (a.off ? '켜기' : '끄기') + '</button> '
                + '<button class="small danger" data-act="del" data-i="' + i + '">지우기</button>'
                + '</td></tr>';

        });

        ui.screen.innerHTML = '<div class="box"><h2>광고 나오는 방식</h2>'
            + '<div class="row"><label>곡 몇 개마다</label><input type="number" id="every" min="1" max="50" value="' + esc(L.every) + '"><span class="file">곡이 끝까지 흘러 끝날 때 센다</span></div>'
            + '<div class="row"><label>최소 간격 (분)</label><input type="number" id="gapMin" min="0" max="1440" value="' + esc(L.gapMin) + '"><span class="file">0 이면 간격 없이</span></div>'
            + '<div class="row"><label>카드만 광고 (초)</label><input type="number" id="seconds" min="3" max="60" value="' + esc(L.seconds) + '"><span class="file">소리 없는 광고를 보여 주는 시간</span></div>'
            + '<div class="row"><label>광고 문의</label><input type="text" id="contact" maxlength="80" value="' + esc(L.contact) + '" placeholder="예) 광고 문의 010-0000-0000 (카드 아래 작게, 없어도 됨)"></div>'
            + '</div>'
            + '<div class="box"><h2>공지 한 줄 <span class="file">(프로그램을 켤 때 한 번 10초 보임, 비우면 없음)</span></h2>'
            + '<div class="row"><label>공지</label><input type="text" id="ntext" maxlength="200" value="' + esc(N.text) + '" placeholder="예) 12월 새 버전이 나왔습니다"></div>'
            + '<div class="row"><label>누르면 열 주소</label><input type="text" id="nlink" value="' + esc(N.link) + '" placeholder="https://... (없어도 됨)"></div>'
            + '</div>'
            + '<div class="box"><div class="row" style="justify-content:space-between"><h2 style="margin:0">광고 목록 (' + L.ads.length + ')</h2><button id="add">+ 새 광고</button></div>'
            + (L.ads.length ? '<table><tr><th></th><th>광고</th><th>종류</th><th>기간</th><th>상태</th><th></th></tr>' + rows + '</table>' : '<div class="empty">광고가 없습니다. 지금은 프로그램에서 광고 없이 곡만 나옵니다.</div>')
            + '</div>'
            + '<div class="row"><button class="main" id="save"' + (state.dirty ? '' : ' disabled') + '>GitHub 에 올리기</button>'
            + '<button id="reload">다시 받기</button>'
            + '<button id="stats">틀린 · 누른 횟수 보기</button>'
            + '<span class="file">' + (state.dirty ? '올리지 않은 바뀐 곳이 있습니다' : '') + '</span></div>';

        for (const k of ['every', 'gapMin', 'seconds']) {

            document.getElementById(k).onchange = (e) => {

                L[k] = parseInt(e.target.value, 10) || 0;
                changed();
                draw();

            };

        }

        document.getElementById('contact').onchange = (e) => {

            L.contact = e.target.value.trim();
            changed();
            draw();

        };

        document.getElementById('ntext').onchange = (e) => {

            // 공지 글이 바뀌면 새 공지로 보고 모든 사용자에게 다시 한 번 보인다
            N.text = e.target.value.trim();
            N.id = '';
            changed();
            draw();

        };

        document.getElementById('nlink').onchange = (e) => {

            const v = e.target.value.trim();

            if (v && !isUrl(v)) {

                say('공지 주소는 https:// 로 시작해야 합니다', true);
                e.target.value = N.link;

                return;

            }

            N.link = v;
            changed();
            draw();

        };

        document.getElementById('add').onclick = async () => {

            const id = await window.adm.newId();

            state.editing = { id: id, audio: '', image: '', title: '', text: '', link: '', from: today(), to: '', weight: 1, bg: '', color: '' };
            state.editIndex = -1;
            state.view = 'edit';
            draw();

        };

        document.getElementById('save').onclick = save;
        document.getElementById('reload').onclick = () => {

            if (!state.dirty || window.confirm('올리지 않은 바뀐 곳이 있습니다. 버리고 다시 받을까요?')) {

                reload();

            }

        };

        document.getElementById('stats').onclick = () => window.adm.link(STATS_URL);

        ui.screen.querySelectorAll('button[data-act]').forEach((b) => {

            b.onclick = () => {

                const i = +b.dataset.i;
                const a = L.ads[i];

                if (b.dataset.act === 'play') {

                    preview(a.audio);

                } else if (b.dataset.act === 'edit') {

                    state.editing = Object.assign({ weight: 1, bg: '', color: '' }, a);
                    state.editIndex = i;
                    state.view = 'edit';
                    draw();

                } else if (b.dataset.act === 'off') {

                    a.off = !a.off;
                    changed();
                    draw();

                } else if (b.dataset.act === 'del') {

                    L.ads.splice(i, 1);
                    changed();
                    draw();
                    say('"' + (a.title || a.id) + '" 을 목록에서 뺐습니다. [GitHub 에 올리기] 를 눌러야 실제로 지워집니다');

                }

            };

        });

    }


    // -----------------------------------------------------------
    // 화면: 광고 추가 · 고치기
    // -----------------------------------------------------------

    function mediaRow(kind, label, hint) {

        const a = state.editing;
        const v = a[kind] || '';
        const from = state.uploads[v] ? '<span class="file">' + esc(shown(v)) + '</span>' : '';

        return '<div class="row"><label>' + label + '</label>'
            + '<input type="text" id="' + kind + '" value="' + esc(state.uploads[v] ? v : v) + '" placeholder="' + esc(hint) + '">'
            + '<button class="small" id="p-' + kind + '">파일 고르기</button>'
            + (v ? '<button class="small" id="x-' + kind + '">비우기</button>' : '')
            + from + '</div>';

    }


    function cardPreview(a) {

        const style = (a.bg ? 'background:' + a.bg + ';' : '') + (a.color ? 'color:' + a.color + ';' : '');
        const sub = a.color ? 'color:' + a.color + ';opacity:.75' : '';
        const img = a.image ? '<img src="' + esc(fileUrl(a.image)) + '">' : '';

        return '<div class="preview" style="' + esc(style) + '"><span class="ad-tag">광고</span>' + img
            + '<div><b id="pvt">' + esc(a.title || '제목') + '</b><span class="t" id="pvx" style="' + esc(sub) + '">' + esc(a.text) + '</span>'
            + (state.list.contact ? '<i class="c" style="' + esc(sub) + '">' + esc(state.list.contact) + '</i>' : '') + '</div>'
            + (a.link ? '<span class="go">자세히 보기</span>' : '') + '</div>';

    }


    function drawEdit() {

        const a = state.editing;

        ui.screen.innerHTML = '<div class="box"><h2>' + (state.editIndex < 0 ? '새 광고' : '광고 고치기') + ' <span class="file">(' + esc(a.id) + ')</span></h2>'
            + mediaRow('audio', '광고 소리', 'https://... mp3 주소, 또는 [파일 고르기] (비우면 카드만)')
            + (a.audio ? '<div class="row"><label></label><button class="small" id="la">미리 듣기</button><span class="file">15~30초 권장</span></div>' : '')
            + mediaRow('image', '그림', 'https://... 그림 주소, 또는 [파일 고르기] (없어도 됨)')
            + '<div class="row"><label>제목 *</label><input type="text" id="title" maxlength="80" value="' + esc(a.title) + '" placeholder="예) 손으로 만든 구두"></div>'
            + '<div class="row"><label>한 줄 설명</label><input type="text" id="text" maxlength="120" value="' + esc(a.text) + '" placeholder="예) PalmtreeSoft 수제화 12월 할인"></div>'
            + '<div class="row"><label>누르면 열 주소</label><input type="text" id="link" value="' + esc(a.link) + '" placeholder="https://... (없어도 됨)"></div>'
            + '<div class="row"><label>기간</label><input type="date" id="from" value="' + esc(a.from) + '"> ~ <input type="date" id="to" value="' + esc(a.to) + '"><span class="file">끝 날짜를 비우면 계속</span></div>'
            + '<div class="row"><label>나오는 비율</label><input type="number" id="weight" min="1" max="100" value="' + esc(a.weight || 1) + '"><span class="file">다른 광고보다 2배 자주 나오게 하려면 2</span></div>'
            + '<div class="row"><label>카드 색</label>'
            + '<input type="checkbox" id="usecol"' + (a.bg ? ' checked' : '') + '><span class="file">직접 정하기</span>'
            + '<span class="file">바탕</span><input type="color" id="bg" value="' + esc(a.bg || '#4a2e1c') + '"' + (a.bg ? '' : ' disabled') + '>'
            + '<span class="file">글자</span><input type="color" id="color" value="' + esc(a.color || '#ffffff') + '"' + (a.bg ? '' : ' disabled') + '></div>'
            + '</div>'
            + '<div class="box"><h2>프로그램에 보일 모습</h2><div id="pv">' + cardPreview(a) + '</div></div>'
            + '<div class="row"><button class="main" id="ok">확인</button><button id="cancel">취소</button>'
            + '<span class="file">확인 뒤 목록 화면에서 [GitHub 에 올리기] 를 눌러야 올라갑니다</span></div>';

        const keep = () => {

            for (const k of ['audio', 'image', 'title', 'text', 'link', 'from', 'to']) {

                a[k] = document.getElementById(k).value.trim();

            }

            a.weight = Math.max(1, Math.min(100, parseInt(document.getElementById('weight').value, 10) || 1));

            if (document.getElementById('usecol').checked) {

                a.bg = document.getElementById('bg').value;
                a.color = document.getElementById('color').value;

            } else {

                a.bg = '';
                a.color = '';

            }

        };

        const refresh = () => {

            keep();
            document.getElementById('pv').innerHTML = cardPreview(a);

        };

        for (const k of ['title', 'text', 'link', 'bg', 'color']) {

            document.getElementById(k).oninput = refresh;

        }

        document.getElementById('usecol').onchange = (e) => {

            document.getElementById('bg').disabled = !e.target.checked;
            document.getElementById('color').disabled = !e.target.checked;
            refresh();

        };

        for (const kind of ['audio', 'image']) {

            document.getElementById(kind).onchange = () => {

                keep();
                draw();

            };

            document.getElementById('p-' + kind).onclick = async () => {

                keep();

                const f = await window.adm.pick(kind);

                if (!f) {

                    return;

                }

                const ext = kind === 'audio' ? '.mp3' : (f.name.match(/\.(jpe?g|png|webp|gif)$/i) || ['.jpg'])[0].toLowerCase();
                const stamp = (await window.adm.newId()).slice(3);
                const name = a.id + '-' + stamp + ext;

                state.uploads[name] = { path: f.path, kind: kind, url: f.url, orig: f.name };
                a[kind] = name;
                draw();

            };

            if (a[kind]) {

                document.getElementById('x-' + kind).onclick = () => {

                    keep();
                    a[kind] = '';
                    draw();

                };

            }

        }

        if (a.audio) {

            document.getElementById('la').onclick = () => {

                keep();
                preview(a.audio);

            };

        }

        document.getElementById('cancel').onclick = () => {

            stopPreview();
            state.view = 'list';
            draw();

        };

        document.getElementById('ok').onclick = () => {

            keep();

            for (const [k, what] of [['audio', '광고 소리'], ['image', '그림']]) {

                if (a[k] && !isUrl(a[k]) && !AD_FILE.test(a[k])) {

                    say(what + ' 칸에는 https:// 주소를 넣거나 [파일 고르기] 를 눌러 주세요', true);

                    return;

                }

            }

            if (!a.title) {

                say('제목을 넣어 주세요', true);

                return;

            }

            if (a.link && !isUrl(a.link)) {

                say('누르면 열 주소는 https:// 로 시작해야 합니다', true);

                return;

            }

            if (a.from && a.to && a.to < a.from) {

                say('끝 날짜가 시작 날짜보다 앞입니다', true);

                return;

            }

            if (state.editIndex < 0) {

                state.list.ads.push(a);

            } else {

                state.list.ads[state.editIndex] = a;

            }

            stopPreview();
            changed();
            state.view = 'list';
            draw();
            say('목록에 넣었습니다. [GitHub 에 올리기] 를 누르면 올라갑니다');

        };

    }


    // -----------------------------------------------------------
    // 올리기 · 다시 받기
    // -----------------------------------------------------------

    async function save() {

        if (state.busy) {

            return;

        }

        state.busy = true;
        stopPreview();
        say('GitHub 에 올리는 중... (처음이면 GitHub 로그인 창이 뜰 수 있습니다)');

        const used = new Set();

        for (const a of state.list.ads) {

            used.add(a.audio);
            used.add(a.image);

        }

        const uploads = Object.keys(state.uploads)
            .filter((n) => used.has(n))
            .map((n) => ({ name: n, path: state.uploads[n].path, kind: state.uploads[n].kind }));
        const r = await window.adm.save(state.list, state.notice, uploads);

        state.busy = false;

        if (!r.ok) {

            say('올리지 못했습니다: ' + r.error, true);

            return;

        }

        state.dirty = false;
        await reload(true);
        say(r.same ? '바뀐 곳이 없어 올릴 것이 없습니다' : '올렸습니다. 프로그램들이 6시간 안에 새 목록을 받아 갑니다');

    }


    async function reload(quiet) {

        if (!quiet) {

            state.error = null;
            state.view = 'start';
            draw();
            say('GitHub 에서 받는 중...');

        }

        const r = await window.adm.load();

        if (!r.ok) {

            state.error = { text: r.error, gitMissing: r.gitMissing, auth: r.auth };
            state.view = 'start';
            draw();
            say('받지 못했습니다: ' + r.error, true);

            return;

        }

        state.list = r.list;
        state.notice = r.notice;
        state.base = r.base;
        state.uploads = {};
        state.dirty = false;
        state.error = null;
        state.view = 'list';
        draw();

        if (!quiet) {

            say('광고 ' + r.list.ads.length + '개를 받았습니다');

        }

    }


    function draw() {

        if (state.view === 'start') {

            drawStart();

        } else if (state.view === 'edit') {

            drawEdit();

        } else {

            drawList();

        }

    }


    // -----------------------------------------------------------
    // F1: 지금 화면의 사용 설명서
    // -----------------------------------------------------------

    const HELP = {
        start: ['처음 받기 · git', [
            '이 프로그램은 데코데스크 관리자 창처럼 <b>이 PC 의 git 과 GitHub 로그인</b>으로 광고를 올립니다. 토큰을 따로 만들 필요가 없습니다.',
            '켤 때마다 GitHub 저장소(coconut-mp3)의 <b>ads 폴더만</b> 내 PC 에 받아 둡니다 (AppData\\Roaming\\cocoNut Ad Manager\\release).',
            '<b>"git 이 없습니다"</b>: Git for Windows 를 설치하세요. 설치 중에는 Next 만 누르면 됩니다. 설치 뒤 이 프로그램을 다시 켭니다.',
            '<b>"GitHub 에 연결하지 못했습니다"</b>: 인터넷 연결을 확인한 뒤 [다시 해 보기].',
            '받아 둔 폴더가 꼬였다면 프로그램을 끄고 위 release 폴더를 지운 뒤 다시 켜면 처음부터 새로 받습니다.'
        ]],
        list: ['광고 목록', [
            '<b>곡 몇 개마다</b>: 곡이 끝까지 흘러 끝난 횟수가 이 숫자가 되면 광고를 한 번 냅니다. 사용자가 다음 곡 버튼으로 넘긴 곡은 세지 않습니다.',
            '<b>최소 간격</b>: 광고와 광고 사이에 적어도 이만큼(분) 지나야 다음 광고가 나옵니다. 30분 정도를 권합니다.',
            '<b>카드만 광고 (초)</b>: 소리 없이 카드만 있는 광고는 이 시간만큼 보여 주고 다음 곡으로 넘어갑니다.',
            '<b>광고 문의</b>: 모든 광고 카드 아래에 작게 나오는 글. 광고주를 모을 때 연락처를 넣으세요.',
            '<b>공지 한 줄</b>: 프로그램을 켤 때 한 번 10초 보입니다. 같은 공지는 사용자마다 한 번만 보이고, 글을 바꾸면 새 공지로 다시 보입니다. 비우면 공지가 없어집니다.',
            '광고가 여러 개면 <b>비율</b>대로 골라 나오고, 바로 앞 광고는 되도록 다시 나오지 않습니다. 꺼짐 · 기간 끝 광고는 나오지 않습니다. 광고가 없으면 지금처럼 곡만 나옵니다.',
            '<b>미리 듣기</b>: 광고 소리를 이 PC 에서 들어 봅니다. <b>끄기</b>: 지우지 않고 잠시 멈춥니다. <b>지우기</b>: 목록과 파일을 지웁니다.',
            '바꾼 뒤에는 반드시 <b>[GitHub 에 올리기]</b> 를 눌러야 올라갑니다. 처음 올릴 때 GitHub 로그인 창이 뜨면 hp7256 계정으로 로그인하세요 (한 번만). 사용자 프로그램은 켤 때와 6시간마다 새 목록을 받아 갑니다.',
            '<b>다시 받기</b>: GitHub 의 지금 목록을 다시 받아 옵니다. <b>틀린 · 누른 횟수 보기</b>: 광고별 집계 페이지 (매일 0시 10분 정리).',
            '단축키: F1 도움말, Esc 도움말 닫기.'
        ]],
        edit: ['광고 추가 · 고치기', [
            '<b>광고 소리</b> (없어도 됨): 두 가지 방법이 있습니다. ① <b>[파일 고르기]</b> 로 내 PC 파일을 고르면 올릴 때 mp3 로 바꿔 저장소에 올립니다 (60초까지, 3MB 까지). ② 칸에 <b>https:// 주소</b>를 붙여 넣습니다. 이때 주소는 mp3 파일 자체를 바로 가리켜야 합니다 (웹페이지 주소는 안 됨). 비우면 소리 없이 카드만 나오는 광고가 됩니다.',
            '<b>그림</b> (없어도 됨): 소리와 같이 파일이나 https 주소. 정사각형 사진이 보기 좋습니다. 파일은 1MB 까지.',
            '<b>제목</b> (꼭 필요) · <b>한 줄 설명</b>: 광고가 나오는 동안 붐박스 위 카드에 보입니다.',
            '<b>누르면 열 주소</b>: 카드를 누르면 열릴 쇼핑몰 · 블로그 주소 (https 만). 비우면 눌러도 아무 일도 없습니다.',
            '<b>기간</b>: 한국 날짜 기준. 끝 날짜를 비우면 끌 때까지 계속 나옵니다.',
            '<b>나오는 비율</b>: 1 이 보통. 2 면 다른 광고보다 두 배 자주 나옵니다.',
            '<b>카드 색</b>: [직접 정하기] 에 체크하면 카드 바탕색과 글자색을 고릅니다. 체크하지 않으면 기본 색.',
            '아래 <b>"프로그램에 보일 모습"</b> 에서 미리 확인하세요. <b>[확인]</b> 은 목록에 넣기만 하고, 목록 화면에서 <b>[GitHub 에 올리기]</b> 를 눌러야 올라갑니다.'
        ]]
    };
    let helpBox = null;


    function toggleHelp(show) {

        if (helpBox) {

            helpBox.remove();
            helpBox = null;

            if (show !== true) {

                return;

            }

        }

        if (show === false) {

            return;

        }

        const h = HELP[state.view] || HELP.list;

        helpBox = document.createElement('div');
        helpBox.className = 'help';
        helpBox.innerHTML = '<div class="in"><button class="close small">닫기 (Esc)</button><h3>도움말: ' + h[0] + '</h3><ul><li>' + h[1].join('</li><li>') + '</li></ul></div>';
        helpBox.onclick = (e) => {

            if (e.target === helpBox || e.target.classList.contains('close')) {

                toggleHelp(false);

            }

        };

        document.body.appendChild(helpBox);

    }


    window.addEventListener('keydown', (e) => {

        if (e.key === 'F1') {

            e.preventDefault();
            toggleHelp();

        } else if (e.key === 'Escape') {

            toggleHelp(false);

        }

    });

    // 올리지 않은 채로 창을 닫으면 물어보도록 바뀐 곳이 있는지 알려 둔다
    setInterval(() => window.adm.dirty(state.dirty), 500);

    reload();

})();
