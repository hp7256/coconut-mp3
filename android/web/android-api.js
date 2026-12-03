// 안드로이드용 window.api
// PC 버전에서는 preload.js 가 window.api 를 만들어 main.js 와 이어 준다.
// 안드로이드에서는 이 파일이 같은 이름의 기능을 만들어 Kotlin(Bridge.kt) 과 이어 준다.
// 그래서 app.js 등 화면 코드는 PC 와 같은 파일을 그대로 쓴다.

(function () {

    const A = window.Android;
    const waits = {};
    const handlers = {};
    let seq = 0;


    // Kotlin 기능 부르기 → Promise
    function call(name) {

        const args = Array.prototype.slice.call(arguments, 1);

        return new Promise((resolve) => {

            if (!A) {

                resolve(null);

                return;

            }

            const id = ++seq;

            waits[id] = resolve;
            A.call(id, name, JSON.stringify(args.map((a) => (a === undefined ? null : a))));

        });

    }


    window.__androidReply = function (id, text) {

        const f = waits[id];

        delete waits[id];

        if (f) {

            f(JSON.parse(text));

        }

    };


    window.__androidEvent = function (name, text) {

        const v = JSON.parse(text);

        for (const fn of handlers[name] || []) {

            fn(v);

        }

    };


    function on(name) {

        return (fn) => {

            (handlers[name] = handlers[name] || []).push(fn);

        };

    }


    function send(name) {

        return function () {

            call.apply(null, [name].concat(Array.prototype.slice.call(arguments)));

        };

    }


    function ask(name) {

        return function () {

            return call.apply(null, [name].concat(Array.prototype.slice.call(arguments)));

        };

    }


    window.api = {
        android: true,
        keepRatio: true,
        portraitSkin: 'p2',                // 기본 세로 스킨: 카세트 데크
        version: A ? A.version() : '',
        fileUrl: (p) => (A ? A.mediaUrl(p) : p),
        loadSettings: ask('loadSettings'),
        saveSettings: ask('saveSettings'),
        openFiles: ask('openFiles'),
        openFolder: ask('openFolder'),
        setSkin: ask('setSkin'),
        ytInfo: ask('ytInfo'),
        ytList: ask('ytList'),
        ytCacheGet: ask('ytCacheGet'),
        ytPrefetch: send('ytPrefetch'),
        onYtCached: on('yt:cached'),
        ytExtract: ask('ytExtract'),
        onYtProgress: on('yt:progress'),
        onSkinChange: on('skin:change'),
        minimize: send('minimize'),
        maximize: () => {},
        editMenu: () => {},
        close: send('close'),
        showMenu: () => showMenu(),
        dragStart: () => {},
        dragEnd: () => {},
        zoom: () => {},
        ytBrowse: ask('ytBrowse'),
        clipRead: ask('clipRead'),
        ytPauseBrowser: () => {},
        onYtUrl: on('yt:url'),
        radioStop: send('radioStop'),
        nowPlaying: send('nowPlaying'),
        recStart: ask('recStart'),
        recData: send('recData'),
        recStop: ask('recStop'),
        recChoose: () => chooseRec(),
        micStart: ask('micStart'),
        micStop: ask('micStop'),
        logWarn: send('log'),
        log: send('log'),
        pcmUrl: (u) => u.replace('/media?', '/pcm?').replace('/radio?', '/pcmradio?'),
        onMediaKey: on('media:key'),
        // 볼륨 노브 = 폰 미디어 볼륨
        sysVolGet: ask('sysVolGet'),
        sysVolSet: send('sysVolSet'),
        onSysVol: on('sysvol'),
        // 폰 도움말 (PC 도움말은 키보드 · 마우스 설명이라 따로)
        helpRows: [
            ['모드', 'MP3 · YouTube · 라디오 · 폴더 · 재생목록 버튼 (버튼 바로 옆을 눌러도 눌림)'],
            ['재생 버튼', 'PLAY · PAUSE · STOP · REC · PREV · REW · FF · NEXT · EJECT'],
            ['볼륨', '볼륨 노브를 손가락으로 돌리기 · 폰 볼륨 버튼과 같이 움직임'],
            ['주파수', '튜닝 노브 돌리기 · ◀ ▶ 버튼 · 눈금판 누르기 · FM / AM 버튼'],
            ['유튜브', '유튜브 앱에서 공유 → 링크 복사 → 붙여넣기 → 링크 재생'],
            ['곡 고르기', '목록 줄을 한 번 누르면 고르기, 두 번 누르면 재생'],
            ['순서 바꾸기', '목록 줄을 꾹 누르고 있다가 (진동) 위아래로 끌어 놓기'],
            ['곡 지우기', '줄을 고르고 휴지통 버튼'],
            ['녹음', 'REC → 재생 중인 소리 또는 마이크 고르기 → REC 한 번 더 누르면 저장 (음악/cocoNut)'],
            ['재생목록', '≡ 메뉴 → 재생목록 저장하기 · 불러오기 (음악/cocoNut/재생목록)'],
            ['스킨', '≡ 메뉴에서 고르기 · 폰을 가로로 돌리면 가로 스킨'],
            ['화면 내리기', '≡ 메뉴 → 화면 내리기 (소리는 계속) · 알림창에서 재생 · 멈춤'],
            ['닫기', '이 창을 누르면 닫힘']
        ],
        radioUrl: (src) => 'https://appassets.androidplatform.net/radio?id=' + encodeURIComponent(src) + '&t=' + Date.now(),
        radioCheck: ask('radioCheck'),
        coverPick: ask('coverPick'),
        coverReset: ask('coverReset'),
        coverGet: ask('coverGet'),
        onCoverMenu: on('cover:menu'),
        filesDropped: () => Promise.resolve(null),
        // 재생목록 저장: 이름은 금속 창에서 묻고 저장은 앱(Kotlin)이
        plSave: async (items, name) => {

            const n = name || await askName('재생목록 저장 <small>음악/cocoNut/재생목록</small>', '내 재생목록');

            return n === null ? null : call('plSave', items, n);

        },
        plMenuPopup: () => showPlMenu(),
        plLoad: () => loadPick(),
        onPlMenu: on('pl:menu'),
        onUpdMsg: on('upd:msg'),
        saveRecording: (data, label) => call('saveRecording', null, label),
        onHelp: on('help:toggle')
        // onPickerOpen 은 만들지 않는다 → PC 용 파일 고르기 창(picker.js)은 쓰지 않고 안드로이드 기본 창을 쓴다
    };


    // -----------------------------------------------------------
    // 메뉴 (≡ 버튼 · 화면 길게 누르기)
    // 안드로이드 기본 창 대신 스킨과 어울리는 금속판 메뉴를 화면 안에 그린다
    // -----------------------------------------------------------

    const ICON = {
        skin: '<svg viewBox="0 0 24 24"><rect x="3" y="2" width="18" height="20" rx="3"/><circle cx="12" cy="14" r="4"/><path d="M7 6h10"/></svg>',
        save: '<svg viewBox="0 0 24 24"><path d="M4 3h13l3 3v15H4z"/><path d="M8 3v6h8V3M8 21v-7h8v7"/></svg>',
        load: '<svg viewBox="0 0 24 24"><path d="M3 7h6l2 2h10v11H3z"/><path d="M12 18v-6M9 15l3-3 3 3"/></svg>',
        list: '<svg viewBox="0 0 24 24"><path d="M8 6h13M8 12h13M8 18h13"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/></svg>',
        help: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7"/><path d="M12 17h.01"/></svg>',
        photo: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="15" rx="2"/><circle cx="12" cy="12.5" r="3.5"/><path d="M8 5l1.5-2h5L16 5"/></svg>',
        reset: '<svg viewBox="0 0 24 24"><path d="M4 12a8 8 0 1 0 2.5-5.8"/><path d="M4 4v5h5"/></svg>',
        down: '<svg viewBox="0 0 24 24"><path d="M12 4v12M6 11l6 6 6-6M4 21h16"/></svg>',
        power: '<svg viewBox="0 0 24 24"><path d="M7 6.5a8 8 0 1 0 10 0"/><path d="M12 3v8"/></svg>',
        music: '<svg viewBox="0 0 24 24"><path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/></svg>',
        mic: '<svg viewBox="0 0 24 24"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4M8 22h8"/></svg>'
    };

    let menuEl = null;


    function fire(name, v) {

        for (const fn of handlers[name] || []) {

            fn(v);

        }

    }


    function closeMenu() {

        if (!menuEl) {

            return false;

        }

        const m = menuEl;

        menuEl = null;

        // 고르지 않고 닫으면 (✕ · 바깥 · 뒤로) 알려 준다
        if (!m.chosen && m.onClose) {

            m.onClose();

        }

        m.classList.remove('show');
        setTimeout(() => m.remove(), 160);

        return true;

    }

    window.__androidBack = closeMenu;


    // items: [{ icon, label, on, act }] 또는 'line' (구분선), onClose: 고르지 않고 닫았을 때
    function openMenu(title, items, onClose) {

        closeMenu();

        const wrap = document.createElement('div');
        const box = document.createElement('div');

        wrap.className = 'amenu';
        box.className = 'amenu-box';
        wrap.appendChild(box);

        const head = document.createElement('div');

        head.className = 'amenu-head';
        head.innerHTML = '<span class="amenu-logo">' + title + '</span><button type="button" class="amenu-x" aria-label="닫기">✕</button>';
        box.appendChild(head);
        head.querySelector('.amenu-x').addEventListener('click', closeMenu);

        for (const it of items) {

            if (it === 'line') {

                const l = document.createElement('div');

                l.className = 'amenu-line';
                box.appendChild(l);

                continue;

            }

            const b = document.createElement('button');

            b.type = 'button';
            b.className = 'amenu-item' + (it.on ? ' on' : '') + (it.danger ? ' danger' : '');
            b.innerHTML = '<span class="amenu-ico">' + (ICON[it.icon] || '') + '</span><span class="amenu-txt">' + it.label + '</span>'
                + (it.on ? '<span class="amenu-led"></span>' : '');
            b.addEventListener('click', () => {

                wrap.chosen = true;
                closeMenu();
                setTimeout(it.act, 60);

            });
            box.appendChild(b);

        }

        // 바깥(어두운 곳)을 누르면 닫기
        wrap.addEventListener('click', (e) => {

            if (e.target === wrap) {

                closeMenu();

            }

        });

        wrap.onClose = onClose || null;
        document.body.appendChild(wrap);
        menuEl = wrap;
        requestAnimationFrame(() => wrap.classList.add('show'));

        return box;

    }


    // 이름 묻기 창 (메뉴와 같은 금속 그림) → 고른 이름, 취소하면 null
    function askName(title, def) {

        return new Promise((resolve) => {

            let done = false;

            const finish = (v) => {

                if (done) {

                    return;

                }

                done = true;
                resolve(v);

            };

            const box = openMenu(title, [], () => finish(null));
            const wrap = box.parentElement;
            const inp = document.createElement('input');
            const row = document.createElement('div');

            inp.type = 'text';
            inp.className = 'amenu-input';
            inp.value = def;
            inp.maxLength = 80;
            row.className = 'amenu-btns';
            row.innerHTML = '<button type="button" class="amenu-item amenu-cancel">취소</button>'
                + '<button type="button" class="amenu-item on amenu-ok">저장</button>';
            box.appendChild(inp);
            box.appendChild(row);

            const ok = () => {

                const v = inp.value.trim();

                wrap.chosen = true;
                closeMenu();
                finish(v || def);

            };

            row.querySelector('.amenu-ok').addEventListener('click', ok);
            row.querySelector('.amenu-cancel').addEventListener('click', () => closeMenu());
            inp.addEventListener('keydown', (e) => {

                if (e.key === 'Enter') {

                    e.preventDefault();
                    ok();

                }

            });

            setTimeout(() => {

                inp.focus();
                inp.select();

            }, 200);

        });

    }


    async function showMenu() {

        const st = (await call('loadSettings')) || {};
        const cover = await call('coverGet');
        const portrait = window.innerHeight > window.innerWidth;
        const skin = st.skin || 'skin1';
        const pskin = st.pskin || 'p2';
        const items = [];

        if (portrait) {

            // 스킨 1 = 카세트 데크 (기본, 그림 p2), 스킨 2 = LP 플레이어 (그림 p1)
            items.push({ icon: 'skin', label: '세로 스킨 1 · 카세트 데크', on: pskin === 'p2', act: () => fire('skin:change', 'p2') });
            items.push({ icon: 'skin', label: '세로 스킨 2 · LP 플레이어', on: pskin === 'p1', act: () => fire('skin:change', 'p1') });

        } else {

            items.push({ icon: 'skin', label: '스킨 1 · 라디오 붐박스', on: skin === 'skin1', act: () => fire('skin:change', 'skin1') });
            items.push({ icon: 'skin', label: '스킨 2 · MP3 & YouTube', on: skin === 'skin2', act: () => fire('skin:change', 'skin2') });

        }

        items.push('line');
        items.push({ icon: 'save', label: '재생목록 저장하기', act: () => fire('pl:menu', 'save') });
        items.push({ icon: 'load', label: '재생목록 불러오기', act: () => fire('pl:menu', 'load') });

        // 앨범 사진 자리가 있는 스킨만
        if ((!portrait && skin === 'skin2') || (portrait && pskin === 'p1')) {

            items.push({ icon: 'photo', label: '앨범 사진 바꾸기', act: () => fire('cover:menu', 'pick') });

            if (cover) {

                items.push({ icon: 'reset', label: '앨범 사진 원래대로', act: () => fire('cover:menu', 'reset') });

            }

        }

        items.push({ icon: 'help', label: '도움말', act: () => fire('help:toggle', null) });
        items.push({ icon: 'help', label: '문제 기록 보기', act: () => call('showLog') });
        items.push('line');
        items.push({ icon: 'down', label: '화면 내리기 (소리는 계속)', act: () => call('minimize') });
        items.push({ icon: 'power', label: '종료', danger: true, act: () => call('close') });

        openMenu('cocoNut MP3 <small>' + (window.api.version || '') + '</small>', items);

    }


    // 녹음 버튼: 무엇을 녹음할지 고르기 (재생 소리 · 마이크) → 'play' / 'mic' / null
    function chooseRec() {

        return new Promise((resolve) => {

            openMenu('녹음 <small>무엇을 녹음할까요?</small>', [
                { icon: 'music', label: '재생 중인 소리<small>음악 · 유튜브 · 라디오</small>', act: () => resolve('play') },
                { icon: 'mic', label: '마이크<small>목소리 · 주변 소리</small>', act: () => resolve('mic') }
            ], () => resolve(null));

        });

    }


    // -----------------------------------------------------------
    // 꺼내기(Eject) = 재생목록 갈아 끼우기
    //   세로 스킨 1 (카세트) : 카세트 문 열림 → 목록 → 고르기 → 문 닫힘
    //   세로 스킨 2 (LP)     : 바늘이 옆으로 비킴 → 목록 → 고르기 → 바늘이 판 위로
    // -----------------------------------------------------------

    let pendingPl = null;               // 꺼내기 창에서 고른 재생목록 (불러오기가 바로 쓴다)

    const DOOR = [22, 725, 576, 285];   // 세로 스킨 1 그림의 카세트 데크 칸 (문 + 이름판)
    const BAY_UP = 200;                 // 데크 칸 위 · 아래 여유
    const BAY_DOWN = 60;
    const ARM = { img: 'arm.webp', box: [265, 65, 166.5, 188], pivot: '162.5px -6px', rest: -18 };   // 턴테이블 안 바늘 팔 (반 크기 좌표)

    const wait = (ms) => new Promise((r) => setTimeout(r, ms));


    function ejectFx() {

        const reel = document.querySelector('#stage img[src*="skins/p2/reel"]');

        if (reel) {

            return cassetteFx(reel.parentElement);

        }

        const tt = document.querySelector('#stage .turntable');

        if (tt && !tt.classList.contains('hidden') && tt.offsetWidth) {

            return lpFx(tt);

        }

        return null;

    }


    function cassetteFx(layer) {

        let hole = layer.querySelector('.cdoor-hole');
        let door = layer.querySelector('.cdoor');

        if (!door) {

            // 뒤 칸(빈 데크) · 문(테이프 + 문틀)을 데크 자리에 겹쳐 둔다
            hole = document.createElement('div');
            door = document.createElement('div');
            hole.className = 'cdoor-hole';
            door.className = 'cdoor';

            // 데크 칸: 문이 젖혀지며 넓어 보여도 칸 밖(VU 미터 쪽)으로 삐져나오지 않게 좌우를 잘라 준다
            // (위쪽은 테이프가 올라올 자리, 아래쪽은 문이 내려올 자리만큼 넉넉히)
            const bay = document.createElement('div');

            bay.className = 'cbay';
            bay.style.left = DOOR[0] + 'px';
            bay.style.top = (DOOR[1] - BAY_UP) + 'px';
            bay.style.width = DOOR[2] + 'px';
            bay.style.height = (DOOR[3] + BAY_UP + BAY_DOWN) + 'px';
            layer.appendChild(bay);

            for (const e of [hole, door]) {

                e.style.left = '0px';
                e.style.top = BAY_UP + 'px';
                e.style.width = DOOR[2] + 'px';
                e.style.height = DOOR[3] + 'px';
                bay.appendChild(e);

            }

            // 테이프는 문에 실려 같이 젖혀지고, 젖혀지는 동안 위로 밀려 나온다
            door.innerHTML = '<div class="cedge"></div><div class="ctape"></div><div class="cframe"></div><div class="cglass"></div>';

        }

        const reels = layer.querySelectorAll('img[src*="skins/p2/reel"]');

        return {

            el: hole,

            open: async () => {

                // 딸깍 → 문이 테이프를 싣고 천천히 앞으로 젖혀진다 (android.css 의 cdoorOpen)
                door.classList.remove('closing');
                hole.classList.add('show');
                door.classList.add('show');
                reels.forEach((r) => (r.style.visibility = 'hidden'));
                await wait(30);
                door.classList.add('opening');
                await wait(3000);

            },

            close: async () => {

                door.classList.remove('opening');
                void door.offsetWidth;
                door.classList.add('closing');
                await wait(2650);
                hole.classList.remove('show');
                door.classList.remove('show', 'closing');
                reels.forEach((r) => (r.style.visibility = ''));

            }

        };

    }


    function lpFx(tt) {

        let arm = tt.querySelector('.tarm');

        // 처음 한 번: 바늘 팔을 지운 판 그림 + 따로 움직이는 팔
        if (!arm) {

            const dir = (tt.style.backgroundImage.match(/url\(["']?(.*?)turntable[^/]*["']?\)/) || [])[1] || 'skins/p1/';

            arm = document.createElement('img');
            arm.className = 'tarm';
            arm.src = dir + ARM.img;
            arm.style.left = ARM.box[0] + 'px';
            arm.style.top = ARM.box[1] + 'px';
            arm.style.width = ARM.box[2] + 'px';
            arm.style.height = ARM.box[3] + 'px';
            arm.style.transformOrigin = ARM.pivot;
            tt.appendChild(arm);
            tt.style.backgroundImage = 'url(' + dir + 'turntable0.webp)';

        }

        return {

            el: tt,

            open: async () => {

                arm.style.transform = 'rotate(' + ARM.rest + 'deg)';
                arm.classList.add('up');
                await wait(900);

            },

            close: async () => {

                arm.style.transform = '';
                await wait(900);
                arm.classList.remove('up');

            }

        };

    }


    // 그림 미리 받아 두기 (처음 누를 때 깜빡이지 않게)
    for (const f of ['skins/p1/turntable0.webp', 'skins/p1/' + ARM.img, 'skins/p2/back.webp', 'skins/p2/frame.webp', 'skins/p2/tape.webp']) {

        new Image().src = f;

    }


    async function showPlMenu() {

        const fx = ejectFx();

        if (fx) {

            await fx.open();

        }

        const names = (await call('plNames')) || [];
        const done = () => {

            if (fx) {

                setTimeout(() => fx.close(), 250);

            }

        };
        const items = names.map((n) => ({
            icon: 'list',
            label: n,
            act: () => {

                pendingPl = n;
                fire('pl:menu', 'load');
                done();

            }
        }));

        if (items.length) {

            items.push('line');

        }

        items.push({ icon: 'load', label: '다른 곳에서 찾기', act: () => { pendingPl = '*'; fire('pl:menu', 'load'); done(); } });
        items.push({ icon: 'save', label: '지금 목록 저장하기', act: () => { fire('pl:menu', 'save'); done(); } });

        const box = openMenu('재생목록 <small>' + (names.length ? '골라 넣기' : '저장된 목록 없음') + '</small>', items, done);

        // 열린 카세트 문 · 비킨 바늘이 보이게: 목록 창은 데크 아래쪽에, 데크는 어둡게 하지 않는다
        if (fx) {

            const r = fx.el.getBoundingClientRect();
            const wrap = box.parentElement;
            const top = Math.round(r.bottom + 8);

            wrap.classList.add('below');
            wrap.style.paddingTop = top + 'px';
            wrap.style.setProperty('--deck', top + 'px');
            box.style.maxHeight = (window.innerHeight - top - 12) + 'px';

        }

    }


    // 재생목록 불러오기: 앱 안 금속 창에서 고른다 (꺼내기 창에서 이미 골랐으면 바로)
    async function loadPick() {

        let want = pendingPl;

        pendingPl = null;

        if (!want) {

            const names = (await call('plNames')) || [];

            if (!names.length) {

                return call('plPick');

            }

            want = await new Promise((resolve) => {

                const items = names.map((n) => ({ icon: 'list', label: n, act: () => resolve(n) }));

                items.push('line');
                items.push({ icon: 'load', label: '다른 곳에서 찾기', act: () => resolve('*') });
                openMenu('재생목록 불러오기', items, () => resolve(null));

            });

        }

        if (!want) {

            return null;

        }

        return want === '*' ? call('plPick') : call('plLoadName', want);

    }


    // 다시 앱으로 돌아왔을 때 (유튜브 링크 복사 후 등)
    on('app:resume')(() => window.dispatchEvent(new Event('focus')));


    // -----------------------------------------------------------
    // 터치 → 마우스
    // 화면 코드는 마우스(누르기 · 끌기 · 오른쪽 버튼 · 더블클릭) 기준이라
    // 손가락 동작을 같은 마우스 신호로 바꿔 보낸다.
    //   누르고 끌기  → mousedown · mousemove · mouseup (다이얼, 스크롤바)
    //   두 번 톡톡   → dblclick (재생목록 곡 재생, 앨범 사진 바꾸기)
    // -----------------------------------------------------------

    let lastTouch = 0;
    let longTimer = 0;
    let longFired = false;
    let start = null;
    let lastTap = { t: 0, el: null };

    const MOVE_PX = 12;


    function mouse(type, el, t, button) {

        el.dispatchEvent(new MouseEvent(type, {
            bubbles: true,
            cancelable: true,
            view: window,
            clientX: t.clientX,
            clientY: t.clientY,
            screenX: t.screenX,
            screenY: t.screenY,
            button: button || 0,
            buttons: type === 'mouseup' ? 0 : 1
        }));

    }


    function scrollable(el) {

        return el && el.closest && el.closest('.list, .helpbox, .pk-list');

    }


    // -----------------------------------------------------------
    // 손가락 터치 넓히기
    // 버튼이 작아서 버튼 바로 옆(그림 바탕)을 눌러도, 가까운 버튼이 눌린 것으로 친다
    // -----------------------------------------------------------

    const NEAR_PX = 18;          // 화면 기준 거리 (이 안에 있는 가장 가까운 버튼)
    let nearTap = null;


    // 스킨 바탕 그림(빈 곳)을 누른 때만 (목록 · 앨범 · 눈금창 등 제 할 일이 있는 곳은 그대로)
    function bare(el) {

        return !!(el && el.classList && (el.classList.contains('skin') || el.classList.contains('cone')));

    }


    function nearest(x, y) {

        let best = null;
        let bestD = NEAR_PX;

        for (const b of document.querySelectorAll('button.hs, button.mb')) {

            const r = b.getBoundingClientRect();

            if (r.width === 0 || r.height === 0 || b.disabled || b.closest('.hidden')) {

                continue;

            }

            // 다른 창(메뉴 · 패널)에 가려진 버튼은 건너뛴다
            const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);

            if (!top || (top !== b && !b.contains(top))) {

                continue;

            }

            const dx = Math.max(r.left - x, 0, x - r.right);
            const dy = Math.max(r.top - y, 0, y - r.bottom);
            const d = Math.hypot(dx, dy);

            if (d < bestD) {

                bestD = d;
                best = b;

            }

        }

        return best;

    }


    document.addEventListener('click', (e) => {

        const n = nearTap;

        nearTap = null;

        if (n && e.target === n.el && Date.now() - n.t < 1500) {

            e.preventDefault();
            e.stopImmediatePropagation();

            n.near.classList.add('tapnear');
            setTimeout(() => n.near.classList.remove('tapnear'), 160);
            n.near.click();

        }

    }, true);


    // -----------------------------------------------------------
    // 재생목록 순서 바꾸기 (손가락)
    // 줄을 잠깐 꾹 누르고 있다가 위아래로 끌어 놓는다
    // 앱(app.js)의 끌어다 놓기(drag · drop) 신호를 그대로 만들어 보낸다
    // -----------------------------------------------------------

    const ROW_HOLD_MS = 450;

    // 안드로이드 화면이 스스로 시작하는 끌기(꾹 누르면 생김)는 막는다: 손가락 끌기는 아래에서 직접 한다
    document.addEventListener('dragstart', (e) => {

        if (e.isTrusted) {

            e.preventDefault();

        }

    }, true);
    let rowHold = null;          // 꾹 누르기 기다리는 중
    let rowMove = null;          // 끌고 있는 중 { row, over, dt }


    function dragEv(type, el, x, y, dt) {

        el.dispatchEvent(new DragEvent(type, {
            bubbles: true,
            cancelable: true,
            clientX: x,
            clientY: y,
            dataTransfer: dt
        }));

    }


    function rowStart(row, x, y) {

        const dt = new DataTransfer();

        rowMove = { row: row, over: null, dt: dt, x: x, y: y, list: row.parentElement };
        dragEv('dragstart', row, x, y, dt);

        if (navigator.vibrate) {

            try {

                navigator.vibrate(25);

            } catch (e) {

                // 진동이 안 되는 폰

            }

        }

    }


    function rowOver(x, y) {

        const m = rowMove;

        m.x = x;
        m.y = y;

        const el = document.elementFromPoint(x, y);
        const row = el && el.closest ? el.closest('.row[draggable="true"]') : null;

        if (row && row.parentElement === m.list) {

            m.over = row;
            dragEv('dragover', row, x, y, m.dt);

        }

        // 목록 위 · 아래 끝에 가까우면 저절로 넘긴다
        const r = m.list.getBoundingClientRect();
        const edge = Math.min(40, r.height / 4);

        if (y < r.top + edge) {

            m.list.scrollTop -= 12;

        } else if (y > r.bottom - edge) {

            m.list.scrollTop += 12;

        }

    }


    function rowEnd(drop) {

        const m = rowMove;

        rowMove = null;

        if (drop && m.over) {

            dragEv('drop', m.over, m.x, m.y, m.dt);

        }

        dragEv('dragend', m.row, m.x, m.y, m.dt);

    }


    document.addEventListener('touchstart', (e) => {

        lastTouch = Date.now();

        if (e.touches.length !== 1) {

            clearTimeout(longTimer);

            return;

        }

        const t = e.touches[0];

        nearTap = null;

        if (bare(e.target)) {

            const n = nearest(t.clientX, t.clientY);

            if (n) {

                nearTap = { el: e.target, near: n, t: Date.now() };

            }

        }

        start = { x: t.clientX, y: t.clientY, el: e.target, moved: false };
        longFired = false;
        mouse('mousedown', e.target, t);

        // 재생목록 줄: 꾹 누르면 순서 바꾸기
        clearTimeout(rowHold);
        rowHold = null;

        const row = e.target.closest ? e.target.closest('.row[draggable="true"]') : null;

        if (row) {

            rowHold = setTimeout(() => {

                rowHold = null;

                if (start && !start.moved && start.el === e.target) {

                    longFired = true;
                    rowStart(row, start.x, start.y);

                }

            }, ROW_HOLD_MS);

        }

        // 길게 누르기 메뉴는 쓰지 않는다 (메뉴는 ≡ 버튼으로)
        clearTimeout(longTimer);

    }, { capture: true, passive: true });


    document.addEventListener('touchmove', (e) => {

        lastTouch = Date.now();

        if (!start || e.touches.length !== 1) {

            return;

        }

        const t = e.touches[0];

        // 재생목록 줄을 끌고 있으면 목록이 밀리지 않게 하고 놓을 자리만 보여 준다
        if (rowMove) {

            if (e.cancelable) {

                e.preventDefault();

            }

            rowOver(t.clientX, t.clientY);

            return;

        }

        if (Math.abs(t.clientX - start.x) > MOVE_PX || Math.abs(t.clientY - start.y) > MOVE_PX) {

            start.moved = true;
            clearTimeout(longTimer);
            clearTimeout(rowHold);
            rowHold = null;

        }

        mouse('mousemove', start.el, t);

        // 목록은 손가락으로 밀어 올리기 · 내리기 (그 밖에서는 화면이 끌려가지 않게)
        if (!scrollable(start.el) && e.cancelable) {

            e.preventDefault();

        }

    }, { capture: true, passive: false });


    function touchEnd(e) {

        lastTouch = Date.now();
        clearTimeout(longTimer);
        clearTimeout(rowHold);
        rowHold = null;

        if (rowMove) {

            mouse('mouseup', start.el, e.changedTouches[0]);
            rowEnd(true);
            start = null;

            return;

        }

        if (!start) {

            return;

        }

        const t = e.changedTouches[0];
        const el = start.el;

        mouse('mouseup', el, t);

        // 두 번 톡톡
        if (!start.moved && !longFired) {

            const now = Date.now();

            if (lastTap.el === el && now - lastTap.t < 350) {

                setTimeout(() => mouse('dblclick', el, t), 0);
                lastTap = { t: 0, el: null };

            } else {

                lastTap = { t: now, el: el };

            }

        }

        start = null;

    }

    document.addEventListener('touchend', touchEnd, { capture: true, passive: true });
    document.addEventListener('touchcancel', touchEnd, { capture: true, passive: true });


    // 브라우저가 터치 뒤에 스스로 만드는 마우스 신호는 막는다 (위에서 이미 보냈으므로 두 번 되지 않게)
    function blockNative(e) {

        // 휴대폰에는 오른쪽 버튼이 없다: 길게 누르기 메뉴는 글자 칸(붙여넣기)에서만
        if (e.type === 'contextmenu' && e.target.tagName !== 'INPUT') {

            e.preventDefault();
            e.stopImmediatePropagation();

            return;

        }

        if (e.isTrusted && Date.now() - lastTouch < 800) {

            if (e.type === 'contextmenu' && e.target.tagName === 'INPUT') {

                return;           // 글자 칸 길게 누르기 = 붙여넣기 메뉴

            }

            e.stopImmediatePropagation();

            if (e.type === 'contextmenu') {

                e.preventDefault();

            }

        }

    }

    for (const type of ['mousedown', 'mousemove', 'mouseup', 'dblclick', 'contextmenu']) {

        window.addEventListener(type, blockNative, true);

    }

    // 길게 눌러 메뉴를 띄웠으면 손을 뗄 때 아래 버튼이 눌리지 않게
    window.addEventListener('click', (e) => {

        if (longFired && e.isTrusted) {

            longFired = false;
            e.preventDefault();
            e.stopImmediatePropagation();

        }

    }, true);

})();
