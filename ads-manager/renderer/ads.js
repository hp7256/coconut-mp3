// ---------------------------------------------------------------
// 광고 등록 창 화면
//   화면 셋: token (처음 한 번 GitHub 연결), list (광고 목록), edit (광고 추가 · 고치기)
//   F1 을 누르면 지금 화면의 설명이 열린다
// ---------------------------------------------------------------

(function () {

    const TOKEN_URL = 'https://github.com/settings/personal-access-tokens/new';
    const STATS_URL = 'https://github.com/hp7256/coconut-mp3/releases/tag/stats';

    const ui = { screen: document.getElementById('screen'), status: document.getElementById('status') };
    const state = {
        view: 'list',
        list: { every: 3, gapMin: 30, ads: [] },
        base: '',
        uploads: {},        // 새로 고른 파일: 파일 이름 → { path, kind, url }
        dirty: false,
        editing: null,      // 고치는 중인 광고 (복사본)
        editIndex: -1,
        busy: false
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


    // 광고 파일 주소: 새로 고른 파일이면 내 PC, 아니면 GitHub
    function fileUrl(name) {

        if (!name) {

            return '';

        }

        if (state.uploads[name]) {

            return state.uploads[name].url;

        }

        return state.base + encodeURIComponent(name);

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
        player.src = fileUrl(name);
        player.play().catch(() => say('소리를 틀지 못했습니다', true));

    }


    // -----------------------------------------------------------
    // 화면: GitHub 연결 (처음 한 번)
    // -----------------------------------------------------------

    function drawToken() {

        ui.screen.innerHTML = '<div class="box"><h2>처음 한 번: GitHub 연결</h2>'
            + '<p>광고를 올리려면 저장소에 쓸 수 있는 열쇠(토큰)가 한 번 필요합니다. 이 PC 에 암호화해서 보관하고, 다음부터는 묻지 않습니다.</p>'
            + '<ol>'
            + '<li>아래 <b>[토큰 만드는 화면 열기]</b> 를 누릅니다 (GitHub 에 로그인되어 있어야 합니다).</li>'
            + '<li>Token name 에 <b>coconut-ads</b>, Expiration 은 <b>No expiration</b> (또는 1년).</li>'
            + '<li>Repository access 에서 <b>Only select repositories</b> → <b>coconut-mp3</b> 하나만 고릅니다.</li>'
            + '<li>Permissions 의 Repository permissions 에서 <b>Contents</b> 를 <b>Read and write</b> 로 바꿉니다.</li>'
            + '<li>맨 아래 <b>Generate token</b> → 나온 글자를 복사해서 아래 칸에 붙여 넣고 <b>[연결하기]</b>.</li>'
            + '</ol>'
            + '<div class="row" style="margin-top:14px"><button id="open">토큰 만드는 화면 열기</button></div>'
            + '<div class="row"><input type="password" id="tok" placeholder="github_pat_ 로 시작하는 글자" style="flex:1;min-width:300px"><button class="main" id="go">연결하기</button></div>'
            + '</div>';

        document.getElementById('open').onclick = () => window.adm.link(TOKEN_URL);
        document.getElementById('go').onclick = async () => {

            say('토큰을 확인하는 중...');

            const r = await window.adm.tokenSet(document.getElementById('tok').value);

            if (!r.ok) {

                say(r.error, true);

                return;

            }

            say('연결되었습니다');
            await reload();

        };

    }


    // -----------------------------------------------------------
    // 화면: 광고 목록
    // -----------------------------------------------------------

    function drawList() {

        const L = state.list;
        let rows = '';

        L.ads.forEach((a, i) => {

            rows += '<tr>'
                + '<td>' + (a.image ? '<img class="thumb" src="' + esc(fileUrl(a.image)) + '">' : '<div class="thumb"></div>') + '</td>'
                + '<td><b>' + esc(a.title || a.id) + '</b><br><span class="file">' + esc(a.text || '') + '</span></td>'
                + '<td class="file">' + esc(a.from || '처음부터') + '<br>~ ' + esc(a.to || '계속') + '</td>'
                + '<td>' + adState(a) + '</td>'
                + '<td style="white-space:nowrap">'
                + '<button class="small" data-act="play" data-i="' + i + '">미리 듣기</button> '
                + '<button class="small" data-act="edit" data-i="' + i + '">고치기</button> '
                + '<button class="small" data-act="off" data-i="' + i + '">' + (a.off ? '켜기' : '끄기') + '</button> '
                + '<button class="small danger" data-act="del" data-i="' + i + '">지우기</button>'
                + '</td></tr>';

        });

        ui.screen.innerHTML = '<div class="box"><h2>광고 나오는 횟수</h2>'
            + '<div class="row"><label>곡 몇 개마다</label><input type="number" id="every" min="1" max="50" value="' + esc(L.every) + '"><span class="file">곡이 끝까지 흘러 끝날 때 센다</span></div>'
            + '<div class="row"><label>최소 간격 (분)</label><input type="number" id="gap" min="0" max="1440" value="' + esc(L.gapMin) + '"><span class="file">0 이면 간격 없이</span></div>'
            + '</div>'
            + '<div class="box"><div class="row" style="justify-content:space-between"><h2 style="margin:0">광고 목록 (' + L.ads.length + ')</h2><button id="add">+ 새 광고</button></div>'
            + (L.ads.length ? '<table><tr><th></th><th>광고</th><th>기간</th><th>상태</th><th></th></tr>' + rows + '</table>' : '<div class="empty">광고가 없습니다. 지금은 프로그램에서 광고 없이 곡만 나옵니다.</div>')
            + '</div>'
            + '<div class="row"><button class="main" id="save"' + (state.dirty ? '' : ' disabled') + '>GitHub 에 저장하기</button>'
            + '<button id="reload">다시 불러오기</button>'
            + '<button id="stats">틀린 · 누른 횟수 보기</button>'
            + '<span class="file">' + (state.dirty ? '저장하지 않은 바뀐 곳이 있습니다' : '') + '</span></div>';

        document.getElementById('every').onchange = (e) => {

            L.every = Math.max(1, Math.min(50, parseInt(e.target.value, 10) || 3));
            state.dirty = true;
            draw();

        };

        document.getElementById('gap').onchange = (e) => {

            L.gapMin = Math.max(0, Math.min(1440, parseInt(e.target.value, 10) || 0));
            state.dirty = true;
            draw();

        };

        document.getElementById('add').onclick = async () => {

            const id = await window.adm.newId();

            state.editing = { id: id, audio: '', image: '', title: '', text: '', link: '', from: today(), to: '' };
            state.editIndex = -1;
            state.view = 'edit';
            draw();

        };

        document.getElementById('save').onclick = save;
        document.getElementById('reload').onclick = () => {

            if (!state.dirty || confirmLeave()) {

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

                    state.editing = Object.assign({}, a);
                    state.editIndex = i;
                    state.view = 'edit';
                    draw();

                } else if (b.dataset.act === 'off') {

                    a.off = !a.off;
                    state.dirty = true;
                    draw();

                } else if (b.dataset.act === 'del') {

                    L.ads.splice(i, 1);
                    state.dirty = true;
                    draw();
                    say('"' + (a.title || a.id) + '" 을 목록에서 뺐습니다. [GitHub 에 저장하기] 를 눌러야 실제로 지워집니다');

                }

            };

        });

    }


    function confirmLeave() {

        return window.confirm('저장하지 않은 바뀐 곳이 있습니다. 버리고 다시 불러올까요?');

    }


    // -----------------------------------------------------------
    // 화면: 광고 추가 · 고치기
    // -----------------------------------------------------------

    function drawEdit() {

        const a = state.editing;
        const img = a.image ? '<img src="' + esc(fileUrl(a.image)) + '">' : '';

        ui.screen.innerHTML = '<div class="box"><h2>' + (state.editIndex < 0 ? '새 광고' : '광고 고치기') + ' <span class="file">(' + esc(a.id) + ')</span></h2>'
            + '<div class="row"><label>광고 소리 *</label><button id="pa">파일 고르기</button><span class="file">' + esc(a.audio ? (state.uploads[a.audio] ? state.uploads[a.audio].orig : a.audio) : 'mp3, m4a, wav (15~30초 권장)') + '</span>'
            + (a.audio ? '<button class="small" id="la">미리 듣기</button>' : '') + '</div>'
            + '<div class="row"><label>그림</label><button id="pi">파일 고르기</button><span class="file">' + esc(a.image ? (state.uploads[a.image] ? state.uploads[a.image].orig : a.image) : '정사각형 jpg, png (없어도 됨)') + '</span>'
            + (a.image ? '<button class="small" id="ri">그림 빼기</button>' : '') + '</div>'
            + '<div class="row"><label>제목 *</label><input type="text" id="title" maxlength="80" value="' + esc(a.title) + '" placeholder="예) 손으로 만든 구두"></div>'
            + '<div class="row"><label>한 줄 설명</label><input type="text" id="text" maxlength="120" value="' + esc(a.text) + '" placeholder="예) PalmtreeSoft 수제화 12월 할인"></div>'
            + '<div class="row"><label>누르면 열 주소</label><input type="text" id="link" value="' + esc(a.link) + '" placeholder="https://... (없어도 됨)"></div>'
            + '<div class="row"><label>기간</label><input type="date" id="from" value="' + esc(a.from) + '"> ~ <input type="date" id="to" value="' + esc(a.to) + '"><span class="file">끝 날짜를 비우면 계속</span></div>'
            + '</div>'
            + '<div class="box"><h2>프로그램에 보일 모습</h2><div class="preview"><span class="ad-tag">광고</span>' + img
            + '<div><b id="pvt">' + esc(a.title || '제목') + '</b><span class="t" id="pvx">' + esc(a.text) + '</span></div>'
            + (a.link ? '<span class="go">자세히 보기</span>' : '') + '</div></div>'
            + '<div class="row"><button class="main" id="ok">확인</button><button id="cancel">취소</button>'
            + '<span class="file">확인 뒤 목록 화면에서 [GitHub 에 저장하기] 를 눌러야 올라갑니다</span></div>';

        const keep = () => {

            for (const k of ['title', 'text', 'link', 'from', 'to']) {

                a[k] = document.getElementById(k).value.trim();

            }

        };

        for (const k of ['title', 'text']) {

            document.getElementById(k).oninput = () => {

                document.getElementById('pvt').textContent = document.getElementById('title').value || '제목';
                document.getElementById('pvx').textContent = document.getElementById('text').value;

            };

        }

        const pick = async (kind) => {

            keep();

            const f = await window.adm.pick(kind);

            if (!f) {

                return;

            }

            const ext = kind === 'audio' ? '.mp3' : (f.name.match(/\.(jpe?g|png|webp)$/i) || ['.jpg'])[0].toLowerCase();
            const stamp = (await window.adm.newId()).slice(3);
            const name = a.id + '-' + stamp + ext;

            state.uploads[name] = { path: f.path, kind: kind, url: f.url, orig: f.name };
            a[kind] = name;
            draw();

        };

        document.getElementById('pa').onclick = () => pick('audio');
        document.getElementById('pi').onclick = () => pick('image');

        if (a.audio) {

            document.getElementById('la').onclick = () => preview(a.audio);

        }

        if (a.image) {

            document.getElementById('ri').onclick = () => {

                keep();
                a.image = '';
                draw();

            };

        }

        document.getElementById('cancel').onclick = () => {

            stopPreview();
            state.view = 'list';
            draw();

        };

        document.getElementById('ok').onclick = () => {

            keep();

            if (!a.audio) {

                say('광고 소리 파일을 골라 주세요', true);

                return;

            }

            if (!a.title) {

                say('제목을 넣어 주세요', true);

                return;

            }

            if (a.link && !/^https?:\/\//i.test(a.link)) {

                say('주소는 http:// 또는 https:// 로 시작해야 합니다', true);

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
            state.dirty = true;
            state.view = 'list';
            draw();
            say('목록에 넣었습니다. [GitHub 에 저장하기] 를 누르면 올라갑니다');

        };

    }


    // -----------------------------------------------------------
    // 저장 · 불러오기
    // -----------------------------------------------------------

    async function save() {

        if (state.busy) {

            return;

        }

        state.busy = true;
        say('GitHub 에 올리는 중... (소리 파일은 mp3 로 바꿔서 올립니다)');

        const used = new Set();

        for (const a of state.list.ads) {

            used.add(a.audio);
            used.add(a.image);

        }

        const uploads = Object.keys(state.uploads)
            .filter((n) => used.has(n))
            .map((n) => ({ name: n, path: state.uploads[n].path, kind: state.uploads[n].kind }));
        const r = await window.adm.save(state.list, uploads);

        state.busy = false;

        if (!r.ok) {

            say('저장하지 못했습니다: ' + r.error, true);

            if (r.auth) {

                state.view = 'token';
                draw();

            }

            return;

        }

        state.dirty = false;
        say('저장했습니다. 프로그램들이 6시간 안에 새 목록을 받아 갑니다');
        await reload(true);

    }


    async function reload(quiet) {

        if (!(await window.adm.tokenHas())) {

            state.view = 'token';
            draw();

            return;

        }

        if (!quiet) {

            say('광고 목록을 불러오는 중...');

        }

        const r = await window.adm.load();

        if (!r.ok) {

            say('목록을 불러오지 못했습니다: ' + r.error, true);

            if (r.auth) {

                state.view = 'token';
                draw();

            }

            return;

        }

        state.list = r.list;
        state.base = r.base;
        state.uploads = {};
        state.dirty = false;
        state.view = 'list';
        draw();

        if (!quiet) {

            say('광고 ' + r.list.ads.length + '개를 불러왔습니다');

        }

    }


    function draw() {

        if (state.view === 'token') {

            drawToken();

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
        token: ['GitHub 연결', [
            '광고 목록과 광고 파일은 GitHub 저장소(coconut-mp3)의 ads 폴더에 올라갑니다. 그래서 처음 한 번 저장소에 쓸 수 있는 토큰이 필요합니다.',
            '토큰은 이 PC 에만 윈도우 암호화로 저장됩니다. 다른 사람에게 보여 주거나 채팅에 붙이지 마세요.',
            '"권한이 없습니다" 가 나오면 토큰을 만들 때 Contents 를 Read and write 로 했는지, 저장소를 coconut-mp3 로 골랐는지 확인하세요.',
            '토큰이 만료되거나 지워지면 저장할 때 이 화면이 다시 나옵니다. 새로 만들어 붙여 넣으면 됩니다.'
        ]],
        list: ['광고 목록', [
            '<b>곡 몇 개마다</b>: 곡이 끝까지 흘러 끝난 횟수가 이 숫자가 되면 광고를 한 번 틉니다. 사용자가 다음 곡 버튼으로 넘긴 곡은 세지 않습니다.',
            '<b>최소 간격</b>: 광고와 광고 사이에 적어도 이만큼(분) 지나야 다음 광고가 나옵니다. 너무 자주 나오면 사용자가 떠나니 30분 정도를 권합니다.',
            '광고가 여러 개면 돌아가며 나옵니다. 꺼짐 · 기간 끝 광고는 나오지 않습니다. 광고가 하나도 없으면 지금처럼 곡만 나옵니다.',
            '<b>미리 듣기</b>: 광고 소리를 이 PC 에서 들어 봅니다. <b>끄기</b>: 지우지 않고 잠시 멈춥니다. <b>지우기</b>: 목록과 파일을 지웁니다.',
            '바꾼 뒤에는 반드시 <b>[GitHub 에 저장하기]</b> 를 눌러야 올라갑니다. 사용자 프로그램은 켤 때와 6시간마다 새 목록을 받아 갑니다.',
            '<b>틀린 · 누른 횟수 보기</b>: 광고별로 몇 번 나왔고 몇 번 눌렸는지 집계 페이지에서 봅니다 (매일 0시 10분에 정리).',
            '단축키: Esc 도움말 닫기.'
        ]],
        edit: ['광고 추가 · 고치기', [
            '<b>광고 소리</b> (꼭 필요): 15~30초가 좋습니다. mp3 가 아니어도(m4a, wav 등) 저장할 때 mp3 로 바꿔 올립니다. 60초가 넘으면 앞 60초만 씁니다. 3MB 까지.',
            '<b>그림</b> (없어도 됨): 정사각형 사진이 보기 좋습니다. 1MB 까지.',
            '<b>제목</b> (꼭 필요) · <b>한 줄 설명</b>: 광고가 나오는 동안 붐박스 위쪽 카드에 보입니다. 아래 "프로그램에 보일 모습" 에서 미리 확인하세요.',
            '<b>누르면 열 주소</b>: 카드를 누르면 열릴 쇼핑몰 · 블로그 주소. 비우면 카드를 눌러도 아무 일도 없습니다.',
            '<b>기간</b>: 한국 날짜 기준. 끝 날짜를 비우면 끌 때까지 계속 나옵니다.',
            '<b>[확인]</b> 은 목록에 넣기만 합니다. 목록 화면에서 <b>[GitHub 에 저장하기]</b> 를 눌러야 올라갑니다.'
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

    // 저장 안 한 채로 창을 닫으면 물어보도록 바뀐 곳이 있는지 알려 둔다
    setInterval(() => window.adm.dirty(state.dirty), 500);

    reload();

})();
