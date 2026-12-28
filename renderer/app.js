// cocoNut MP3 - 화면 동작
// 스킨 좌표표(skins.js)를 읽어 이미지 위에 버튼, 바늘, 글자를 얹고 오디오 엔진과 연결한다.

(function () {

    const api = window.api;
    const engine = new window.AudioEngine();

    // 소리 장치(AudioContext)는 사람이 누른 순간에만 깨울 수 있다
    // 유튜브 주소를 받아 오는 동안 기다리다 깨우면 늦어서 "재생 중" 인데 소리가 안 나는 일이 생긴다 (휴대폰 앱 첫 재생)
    // 그래서 화면을 누를 때마다 미리 깨워 둔다
    for (const type of ['pointerdown', 'touchend', 'keydown']) {

        document.addEventListener(type, () => engine.resume(), true);

    }
    const stage = document.getElementById('stage');
    let layer = null;               // 값이 있으면 mk() 가 여기에 붙인다 (세로 스킨 2 의 겹쳐 보이는 화면)

    const PRESETS = {
        '플랫': [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
        '록': [5, 4, 3, 1, -1, -1, 1, 3, 4, 5],
        '팝': [-1, 1, 3, 4, 3, 1, -1, -1, 0, 0],
        '재즈': [3, 2, 1, 2, -1, -1, 0, 1, 2, 3],
        '클래식': [4, 3, 2, 1, -1, -1, 0, 2, 3, 4],
        '보컬': [-2, -1, 0, 2, 4, 4, 3, 1, 0, -1],
        '저음 강조': [7, 6, 5, 3, 1, 0, 0, 0, 0, 0]
    };
    const BAND_LABELS = ['31', '62', '125', '250', '500', '1k', '2k', '4k', '8k', '16k'];
    const AM_KH = [530, 600, 700, 800, 900, 1000, 1200, 1400, 1600];
    const AM_XS = [479, 594, 690, 778, 869, 971, 1062, 1145, 1228];

    const state = {
        skin: 'skin1',
        power: true,
        mode: 'mp3',
        deck: 'stop',
        band: 'FM',
        fm: 89.1,
        am: 711,
        repeat: false,
        shuffle: false,
        volume: 65,
        gains: PRESETS['플랫'].slice(),
        eqOn: true,
        preset: '플랫',
        files: [],
        found: [],
        scanning: false,
        current: 0,
        url: '',
        msg: '',
        extracting: -1,
        bigList: false,
        eqOpen: false,
        lyrOpen: false,
        lyricsAuto: false
    };

    let skin = null;
    let ui = {};
    let msgTimer = null;
    let tuneTimer = null;
    let radioSrc = '';
    let recorder = null;
    let volAcc = 0;
    let saveTimer = null;


    // -----------------------------------------------------------
    // 작은 도우미
    // -----------------------------------------------------------

    // -----------------------------------------------------------
    // 휴대폰 앱: 스킨 그림의 음원 추출 버튼 지우기
    // 링크 칸과 링크 재생 버튼 사이의 빈 바탕을 옆으로 늘려 두 버튼 자리를 덮고,
    // 링크 재생 버튼 그림을 오른쪽 끝(추출 버튼 끝)으로 옮겨 다시 깐다
    // -----------------------------------------------------------

    function noExtract(y) {

        const p = y.play;
        const e = y.extract;
        const f = y.field;
        const sh = (e[0] + e[2]) - (p[0] + p[2]);
        const top = Math.min(p[1], e[1]) - 3;
        const bot = Math.max(p[1] + p[3], e[1] + e[3]) + 3;
        const sx = f[0] + f[2] + 5;               // 바탕을 떠 올 빈 칸 (링크 칸 끝 ~ 재생 버튼 앞)
        const sw = Math.max(4, p[0] - 5 - sx);
        const cx = p[0] - 3;
        const cw = (e[0] + e[2] + 3) - cx;
        const k = cw / sw;                        // 빈 칸을 가로로 늘리는 배율

        const back = mk('div', 'skinpatch', [cx, top, cw, bot - top]);

        back.style.backgroundImage = 'url(' + skin.dir + 'skin.webp)';
        back.style.backgroundRepeat = 'no-repeat';
        back.style.backgroundSize = (skin.width * k) + 'px ' + skin.height + 'px';
        back.style.backgroundPosition = (-sx * k) + 'px ' + (-top) + 'px';

        // 링크 재생 버튼 그림 (그림자까지 조금 넉넉히)
        const m = 3;
        const btn = mk('div', 'skinpatch', [p[0] + sh - m, p[1] - m, p[2] + m * 2, p[3] + m * 2]);

        btn.style.backgroundImage = 'url(' + skin.dir + 'skin.webp)';
        btn.style.backgroundRepeat = 'no-repeat';
        btn.style.backgroundSize = skin.width + 'px ' + skin.height + 'px';
        btn.style.backgroundPosition = (-(p[0] - m)) + 'px ' + (-(p[1] - m)) + 'px';

        const wide = (b) => [b[0], b[1], b[2] + sh, b[3]];
        const move = (b) => [b[0] + sh, b[1], b[2], b[3]];

        return Object.assign({}, y, {
            field: wide(f),
            input: wide(y.input),
            clear: move(y.clear),
            play: move(p),
            extract: null
        });

    }


    function mk(tag, cls, box, parent) {

        const e = document.createElement(tag);

        if (cls) {

            e.className = cls;

        }

        if (box) {

            e.style.position = 'absolute';
            e.style.left = box[0] + 'px';
            e.style.top = box[1] + 'px';

            if (box[2] !== undefined) {

                e.style.width = box[2] + 'px';

            }

            if (box[3] !== undefined) {

                e.style.height = box[3] + 'px';

            }

        }

        (parent || layer || stage).appendChild(e);

        return e;

    }


    function img(src, box, cls, parent) {

        const e = mk('img', cls || '', box, parent);

        e.src = skin.dir + src;
        e.alt = '';
        e.draggable = false;

        return e;

    }


    function hot(box, label, fn, parent) {

        const b = mk('button', 'hs', box, parent);

        b.type = 'button';
        b.setAttribute('aria-label', label);
        b.title = label;
        b.addEventListener('click', fn);

        return b;

    }


    // 스킨 그림의 스크롤바를 실제로 움직이게 한다 (▲ ▼ 버튼, 막대 끌기, 길 클릭, 휠)
    function buildScrollBar(sc) {

        const list = ui.list;
        const T = sc.track;

        list.classList.add('noscroll');

        const track = mk('div', 'sbtrack', T);

        track.style.backgroundImage = 'url(' + skin.dir + 'sbtrack.png)';

        const thumb = img('sbthumb.png', [0, 0, T[2], 20], 'sbthumb', track);

        function step(n) {

            list.scrollTop += n * (skin.playlist.row || 30);

        }

        if (sc.up) {

            hot(sc.up, '목록 위로', () => step(-1)).classList.add('sbbtn');

        }

        if (sc.down) {

            hot(sc.down, '목록 아래로', () => step(1)).classList.add('sbbtn');

        }

        function place() {

            const total = list.scrollHeight;
            const view = list.clientHeight;
            const h = total > view ? Math.max(16, Math.round(T[3] * view / total)) : T[3];
            const room = T[3] - h;
            const top = total > view ? Math.round(room * list.scrollTop / (total - view)) : 0;

            thumb.style.height = h + 'px';
            thumb.style.top = top + 'px';

        }

        list.addEventListener('scroll', place);
        new MutationObserver(place).observe(list, { childList: true, subtree: true });

        // 길(빈 곳) 클릭: 한 화면씩
        track.addEventListener('mousedown', (e) => {

            if (e.target === thumb) {

                return;

            }

            const r = thumb.getBoundingClientRect();

            if (e.clientY < r.top) {

                list.scrollTop -= list.clientHeight;

            } else {

                list.scrollTop += list.clientHeight;

            }

        });

        // 막대 끌기
        thumb.addEventListener('mousedown', (e) => {

            e.preventDefault();
            e.stopPropagation();

            const y0 = e.clientY;
            const s0 = list.scrollTop;
            const k = track.getBoundingClientRect().height / T[3];

            function move(ev) {

                const room = T[3] - thumb.offsetHeight;
                const total = list.scrollHeight - list.clientHeight;

                if (room > 0) {

                    list.scrollTop = s0 + (ev.clientY - y0) / k / room * total;

                }

            }

            function stop() {

                window.removeEventListener('mousemove', move);
                window.removeEventListener('mouseup', stop);

            }

            window.addEventListener('mousemove', move);
            window.addEventListener('mouseup', stop);

        });

        // 스크롤바 위에서 휠
        track.addEventListener('wheel', (e) => {

            e.stopPropagation();
            list.scrollTop += e.deltaY;

        });

        place();

    }


    // 지금 소리가 나가는 장치가 이어폰 · 헤드폰인지 이름으로 알아본다
    const PHONES = /headphone|headset|earphone|earbud|airpods|buds|hands-free|handsfree|헤드폰|헤드셋|이어폰|핸즈프리/i;

    async function checkPhones() {

        if (!ui.jack || !navigator.mediaDevices) {

            return;

        }

        let label = '';

        try {

            const list = await navigator.mediaDevices.enumerateDevices();
            const outs = list.filter((d) => d.kind === 'audiooutput');
            const def = outs.find((d) => d.deviceId === 'default') || outs[0];

            label = def ? def.label : '';

        } catch (e) {

            label = '';

        }

        const on = PHONES.test(label);

        state.phones = on;
        ui.jack.classList.toggle('hidden', !on);

        if (ui.jackIcon) {

            ui.jackIcon.classList.toggle('hidden', !on);

        }

        ui.jack.title = '소리 출력: ' + (label || '알 수 없음');

    }


    if (navigator.mediaDevices) {

        navigator.mediaDevices.addEventListener('devicechange', checkPhones);

    }


    async function pickCover() {

        if (!ui.cover) {

            toast('앨범 사진은 스킨 2 에 있습니다');

            return;

        }

        const url = await api.coverPick();

        if (url) {

            showCover(url);
            toast('앨범 사진을 바꿨습니다');

        }

    }


    async function resetCover() {

        if (!ui.cover || ui.cover.classList.contains('hidden')) {

            return;

        }

        await api.coverReset();
        showCover(null);
        toast('원래 사진으로 돌렸습니다');

    }


    // -----------------------------------------------------------
    // 재생목록 저장 · 불러오기 (M3U8 파일)
    // -----------------------------------------------------------

    // 작은 창: 이름 묻기 (확인 → 이름, 취소 → null)
    // -----------------------------------------------------------
    // 금속판 작은 창 (휴대폰 메뉴와 같은 그림): 이름 묻기 · 재생목록 고르기
    // -----------------------------------------------------------

    function metalBox(title, onClose) {

        const wrap = document.createElement('div');
        const box = document.createElement('div');
        const head = document.createElement('div');

        wrap.className = 'amenu';
        box.className = 'amenu-box';
        head.className = 'amenu-head';
        head.innerHTML = '<span class="amenu-logo">' + title + '</span><button type="button" class="amenu-x" aria-label="닫기">✕</button>';
        box.appendChild(head);
        wrap.appendChild(box);

        let closed = false;

        const close = (chosen) => {

            if (closed) {

                return;

            }

            closed = true;
            document.removeEventListener('keydown', onKey, true);
            wrap.classList.remove('show');
            setTimeout(() => wrap.remove(), 160);

            if (!chosen && onClose) {

                onClose();

            }

        };

        const onKey = (e) => {

            if (e.key === 'Escape') {

                e.preventDefault();
                e.stopPropagation();
                close(false);

            }

        };

        head.querySelector('.amenu-x').addEventListener('click', () => close(false));

        wrap.addEventListener('click', (e) => {

            if (e.target === wrap) {

                close(false);

            }

        });

        document.addEventListener('keydown', onKey, true);
        document.body.appendChild(wrap);
        requestAnimationFrame(() => wrap.classList.add('show'));

        return { box: box, close: close };

    }


    // 이름 묻기 → 적은 이름, 취소하면 null
    function askName(title, def, okLabel) {

        return new Promise((resolve) => {

            const m = metalBox(title, () => resolve(null));
            const inp = document.createElement('input');
            const row = document.createElement('div');

            inp.type = 'text';
            inp.className = 'amenu-input';
            inp.value = def;
            inp.maxLength = 80;
            inp.spellcheck = false;
            row.className = 'amenu-btns';
            row.innerHTML = '<button type="button" class="amenu-item amenu-cancel">취소</button>'
                + '<button type="button" class="amenu-item on amenu-ok"></button>';
            row.querySelector('.amenu-ok').textContent = okLabel;
            m.box.appendChild(inp);
            m.box.appendChild(row);

            const ok = () => {

                m.close(true);
                resolve(inp.value.trim() || def);

            };

            row.querySelector('.amenu-ok').addEventListener('click', ok);
            row.querySelector('.amenu-cancel').addEventListener('click', () => m.close(false));

            inp.addEventListener('keydown', (e) => {

                if (e.key === 'Enter') {

                    e.preventDefault();
                    ok();

                }

            });

            setTimeout(() => {

                inp.focus();
                inp.select();

            }, 60);

        });

    }


    // 저장해 둔 재생목록 고르기 (최근 것부터, 맨 끝은 "다른 곳에서 찾기...") → 파일, 'other', 취소하면 null
    function choosePlaylist(list) {

        return new Promise((resolve) => {

            const m = metalBox('재생목록 불러오기 <small>내 음악\\cocoNut\\재생목록</small>', () => resolve(null));
            const LIST_ICO = '<svg viewBox="0 0 24 24"><path d="M4 6h11M4 12h11M4 18h7"/><path d="M18 14v6M15 17h6"/></svg>';
            const DIR_ICO = '<svg viewBox="0 0 24 24"><path d="M3 7h6l2 2h10v10H3z"/></svg>';

            const add = (label, value, ico, cls) => {

                const b = document.createElement('button');

                b.type = 'button';
                b.className = 'amenu-item' + (cls || '');
                b.innerHTML = '<span class="amenu-ico">' + ico + '</span><span class="amenu-txt"></span>';
                b.querySelector('.amenu-txt').textContent = label;
                b.addEventListener('click', () => {

                    m.close(true);
                    resolve(value);

                });
                m.box.appendChild(b);

            };

            list.forEach((x) => add(x.name, x.file, LIST_ICO, ' pl-row'));

            const line = document.createElement('div');

            line.className = 'amenu-line';
            m.box.appendChild(line);
            add('다른 곳에서 찾기...', 'other', DIR_ICO, ' pl-other');

        });

    }


    // -----------------------------------------------------------
    // 꺼내기(EJECT) = 테이프 갈아 끼우기
    //   스킨 1: 카세트 문이 딸깍 열리고 테이프가 올라온다 → 목록 고르기 → 문 닫힘
    //   스킨 2: 카세트가 없어 바로 목록 창
    // -----------------------------------------------------------

    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    let ejectBusy = false;


    function buildDoor() {

        const D = skin.door;

        ui.door = null;

        if (!D) {

            return;

        }

        if (D.art) {

            buildDoorArt(D);

            return;

        }

        const UP = D.rise + 40;          // 테이프가 올라올 자리
        const DOWN = 40;                 // 문이 내려올 자리
        const bay = mk('div', 'cbay', [D.box[0], D.box[1] - UP, D.box[2], D.box[3] + UP + DOWN]);
        const hole = mk('div', 'cdoor-hole', [0, UP, D.box[2], D.box[3]], bay);

        // 테이프는 데크 안에 서 있고 (문과 따로), 문만 앞으로 젖혀진다 → 유리 너머로 테이프가 보인다
        const tape = mk('div', 'ctape', [D.tape[0], UP + D.tape[1], D.tape[2], D.tape[3]], bay);
        const door = mk('div', 'cdoor', [0, UP, D.box[2], D.box[3]], bay);

        if (D.clip) {

            bay.style.overflow = 'hidden';          // 옆 칸으로 삐져나오면 안 되는 스킨 (휴대폰 세로)

        }

        if (D.persp) {

            bay.style.setProperty('--persp', D.persp + 'px');     // 문이 큰 스킨은 멀리서 본 것처럼 (아래가 덜 벌어진다)

        }

        hole.style.backgroundImage = 'url(' + skin.dir + 'door-back.png)';
        hole.innerHTML = '<div class="hwall l"></div><div class="hwall r"></div><div class="hshade"></div>';
        tape.innerHTML = '<div class="tback"></div><div class="ttop"></div><div class="tbot"></div><div class="tleft"></div><div class="tright"></div><div class="tface"></div>';
        door.innerHTML = '<div class="carm l"></div><div class="carm r"></div><div class="cedge"></div><div class="cframe"></div><div class="cglass"></div>';
        tape.querySelector('.tface').style.backgroundImage = 'url(' + skin.dir + 'door-tape.png)';
        door.querySelector('.cframe').style.backgroundImage = 'url(' + skin.dir + 'door-frame.png)';

        const glass = door.querySelector('.cglass');

        glass.style.left = D.tape[0] + 'px';
        glass.style.top = D.tape[1] + 'px';
        glass.style.width = D.tape[2] + 'px';
        glass.style.height = D.tape[3] + 'px';
        tape.style.setProperty('--rise', -D.rise + 'px');

        if (D.thick) {

            tape.style.setProperty('--tz', D.thick + 'px');

        }

        ui.door = { bay: bay, hole: hole, door: door, tape: tape };

        // 그림 미리 받아 두기 (처음 누를 때 깜빡이지 않게)
        for (const f of ['door-back.png', 'door-frame.png', 'door-tape.png']) {

            new Image().src = skin.dir + f;

        }

    }


    // 그림으로 된 문 (스킨 1, door.art): 데크 칸 그림(door-back.png) 위에 테이프(door-tape.png)가 서 있고,
    // 펴 놓은 문틀 그림(door-frame.png)이 아래 경첩을 축으로 앞으로 눕는다 (door.angle 까지).
    // 문이 열릴수록 테이프는 조금씩 내려온다 (door.drop px). 칸 · 테이프 · 문은 늘 그려 두고 꺼내기 때 움직이기만 한다.
    // 원근(door.persp)은 문이 반쯤 열렸을 때 참고 그림과 똑같이 겹치도록 계산한 값이다 (tools/doorgeo.py · make-door-ref.py)
    function buildDoorArt(D) {

        const B = D.back;
        const T = D.tape;
        const bay = mk('div', 'cbay art', B);
        const hole = mk('div', 'cdoor-hole', [0, 0, B[2], B[3]], bay);
        const cas = mk('div', 'ccas', [T[0] - B[0], T[1] - B[1], T[2], T[3]], bay);
        const door = mk('div', 'cdoor', [D.box[0] - B[0], D.box[1] - B[1], D.box[2], D.box[3]], bay);
        const parts = { cedge: 'door-edge.png', cframe: 'door-frame.png', cglass: 'door-glass.png' };

        hole.style.backgroundImage = 'url(' + skin.dir + 'door-back.png)';
        cas.style.backgroundImage = 'url(' + skin.dir + 'door-tape.png)';
        door.innerHTML = '<div class="cedge"></div><div class="cframe"></div><div class="cglass"></div>';

        for (const k in parts) {

            door.querySelector('.' + k).style.backgroundImage = 'url(' + skin.dir + parts[k] + ')';

        }

        bay.style.setProperty('--persp', D.persp + 'px');
        bay.style.setProperty('--edge', D.edge + 'px');

        // 릴은 테이프에 붙어 함께 움직이고, 문 유리 뒤에서 돈다
        for (const r of ui.reels) {

            r.style.left = (parseFloat(r.style.left) - T[0]) + 'px';
            r.style.top = (parseFloat(r.style.top) - T[1]) + 'px';
            cas.appendChild(r);

        }

        ui.door = { bay: bay, hole: hole, door: door, tape: null, cas: cas, art: D };
        doorArtPose(0);

    }


    // 그림 문을 a 도만큼 연 모습으로: 문은 젖혀지고, 테이프는 그만큼 내려온다 (처음엔 거의 안 움직이다 뒤로 갈수록 많이)
    function doorArtPose(a) {

        const d = ui.door;
        const D = d.art;
        const t = Math.max(0, a / D.angle);

        d.door.style.transform = 'perspective(' + D.persp + 'px) rotateX(' + (-a).toFixed(3) + 'deg)';
        d.cas.style.transform = 'translateY(' + (D.drop * Math.pow(t, D.dropPow || 2.75)).toFixed(2) + 'px)';

    }


    // CSS cubic-bezier 와 같은 속도 곡선
    function bezier(x1, y1, x2, y2) {

        return (x) => {

            let t = x;

            for (let i = 0; i < 8; i++) {

                const fx = 3 * x1 * t * (1 - t) * (1 - t) + 3 * x2 * t * t * (1 - t) + t * t * t - x;
                const dx = 3 * x1 * (1 - t) * (1 - 3 * t) + 3 * x2 * t * (2 - 3 * t) + 3 * t * t;

                if (Math.abs(dx) < 1e-6) {

                    break;

                }

                t -= fx / dx;

            }

            t = Math.max(0, Math.min(1, t));

            return 3 * y1 * t * (1 - t) * (1 - t) + 3 * y2 * t * t * (1 - t) + t * t * t;

        };

    }


    const EASE_OUT = bezier(0, 0, 0.58, 1);
    const EASE_IO = bezier(0.42, 0, 0.58, 1);

    // 그림 문 움직임: [시각(0~1), 각도(다 열린 각도의 몇 배 또는 도), 다음 구간의 속도 곡선]
    //   열기: 딸깍 하고 살짝 튕긴 뒤 → 끝까지 눕고 → 조금 되튀어 멈춘다. 닫기: 올라와 딸깍 닫힌다
    const DOOR_ART_OPEN = [[0, { deg: 0 }, EASE_OUT], [0.06, { deg: 5 }, EASE_IO], [0.12, { deg: 2.5 }, bezier(0.4, 0, 0.3, 1)],
        [0.84, { k: 1.02 }, EASE_IO], [0.93, { k: 0.985 }, EASE_IO], [1, { k: 1 }, null]];
    const DOOR_ART_CLOSE = [[0, { k: 1 }, bezier(0.45, 0, 0.7, 0.55)], [0.88, { deg: -1.2 }, EASE_OUT], [0.94, { deg: 0.8 }, EASE_IO], [1, { deg: 0 }, null]];


    function doorArtRun(keys, ms) {

        const A = ui.door.art.angle;
        const deg = (v) => (v.k !== undefined ? v.k * A : v.deg);

        return new Promise((done) => {

            const t0 = performance.now();

            const step = () => {

                const p = Math.min(1, (performance.now() - t0) / ms);
                let i = 0;

                while (i < keys.length - 2 && p >= keys[i + 1][0]) {

                    i++;

                }

                const a = keys[i];
                const b = keys[i + 1];
                const u = Math.max(0, Math.min(1, (p - a[0]) / (b[0] - a[0])));

                doorArtPose(deg(a[1]) + (deg(b[1]) - deg(a[1])) * a[2](u));

                if (p < 1) {

                    requestAnimationFrame(step);

                } else {

                    done();

                }

            };

            step();

        });

    }


    // 스킨 2: 앨범 재킷 뒤에 LP판을 숨겨 두고, 꺼내기를 누르면 재킷 위로 빠져나온다
    function buildLp() {

        ui.lp = null;

        if (skin.door || skin.turntable || !ui.artbox) {

            return;

        }

        const A = skin.art;
        const d = Math.round(Math.min(A[2], A[3]) * 0.94);
        const lp = mk('div', 'lp', [A[0] + Math.round((A[2] - d) / 2), A[1] + Math.round((A[3] - d) / 2), d, d]);

        lp.innerHTML = '<div class="lp-disc"><div class="lp-label"></div><div class="lp-hole"></div></div>';
        lp.style.setProperty('--rise', -Math.round(A[3] * 0.62) + 'px');
        stage.insertBefore(lp, ui.artbox);
        ui.lp = lp;

    }


    async function lpOpen() {

        const lp = ui.lp;
        const label = lp.querySelector('.lp-label');
        const pic = ui.cover && !ui.cover.classList.contains('hidden') && ui.cover.src ? ui.cover.src : (skin.artImg ? skin.dir + skin.artImg : '');

        label.style.backgroundImage = pic ? 'url("' + pic + '")' : '';
        lp.classList.remove('closing');
        lp.classList.add('show');
        await wait(30);
        lp.classList.add('opening');
        await wait(1600);

    }


    async function lpClose() {

        const lp = ui.lp;

        lp.classList.remove('opening');
        void lp.offsetWidth;
        lp.classList.add('closing');
        await wait(1300);
        lp.classList.remove('show', 'closing');

    }


    async function doorOpen() {

        const d = ui.door;

        if (d.art) {

            await doorArtRun(DOOR_ART_OPEN, 3000);

            return;

        }

        d.door.classList.remove('closing');
        d.tape.classList.remove('closing');
        d.hole.classList.add('show');
        d.tape.classList.add('show');
        d.door.classList.add('show');
        // 스킨 그림의 닫힌 문과 같은 그림이 그 자리에 겹쳐진 뒤 열린다 (바뀌는 티가 나지 않는다)
        await wait(60);
        ui.reels.forEach((r) => (r.style.visibility = 'hidden'));
        d.hole.classList.add('open');
        d.door.classList.add('opening');
        d.tape.classList.add('opening');
        await wait(3000);

    }


    async function doorClose() {

        const d = ui.door;

        if (d.art) {

            await doorArtRun(DOOR_ART_CLOSE, 2600);

            return;

        }

        d.door.classList.remove('opening');
        d.tape.classList.remove('opening');
        void d.door.offsetWidth;
        d.door.classList.add('closing');
        d.tape.classList.add('closing');
        setTimeout(() => d.hole.classList.remove('open'), 1300);
        await wait(2650);
        ui.reels.forEach((r) => (r.style.visibility = ''));
        d.hole.classList.remove('show');
        d.door.classList.remove('show', 'closing');
        d.tape.classList.remove('show', 'closing');

    }


    async function ejectMenu() {

        if (ejectBusy) {

            return;

        }

        ejectBusy = true;

        const door = ui.door;
        const lp = ui.lp;

        // 앱 쪽이 맡는 꺼내기 효과 (휴대폰 세로 LP 스킨의 바늘): { el, open(), close() }
        const own = !door && !lp && api.ejectFx ? api.ejectFx() : null;

        if (door) {

            await doorOpen();

        } else if (lp) {

            await lpOpen();

        } else if (own) {

            await own.open();

        }

        const list = await api.plList();
        let done = false;

        const finish = () => {

            if (done) {

                return;

            }

            done = true;

            if (door) {

                setTimeout(() => doorClose().then(() => (ejectBusy = false)), 250);

            } else if (lp) {

                setTimeout(() => lpClose().then(() => (ejectBusy = false)), 250);

            } else if (own) {

                setTimeout(() => own.close().then(() => (ejectBusy = false)), 250);

            } else {

                ejectBusy = false;

            }

        };

        const m = metalBox('재생목록 <small>' + (list.length ? '골라 넣기' : '저장된 목록 없음') + '</small>', finish);
        const LIST_ICO = '<svg viewBox="0 0 24 24"><path d="M4 6h11M4 12h11M4 18h7"/><path d="M18 14v6M15 17h6"/></svg>';
        const DIR_ICO = '<svg viewBox="0 0 24 24"><path d="M3 7h6l2 2h10v10H3z"/></svg>';
        const SAVE_ICO = '<svg viewBox="0 0 24 24"><path d="M5 4h11l3 3v13H5z"/><path d="M8 4v5h7V4M8 20v-6h8v6"/></svg>';

        const add = (label, ico, cls, act) => {

            const b = document.createElement('button');

            b.type = 'button';
            b.className = 'amenu-item' + (cls || '');
            b.innerHTML = '<span class="amenu-ico">' + ico + '</span><span class="amenu-txt"></span>';
            b.querySelector('.amenu-txt').textContent = label;
            b.addEventListener('click', async () => {

                m.close(true);
                await act();
                finish();

            });
            m.box.appendChild(b);

        };

        list.forEach((x) => add(x.name, LIST_ICO, ' pl-row', async () => applyPlaylist(await api.plLoadFile(x.file))));

        if (list.length) {

            const line = document.createElement('div');

            line.className = 'amenu-line';
            m.box.appendChild(line);

        }

        add('다른 곳에서 찾기...', DIR_ICO, ' pl-other', async () => applyPlaylist(await api.plLoad()));
        add('지금 목록 저장하기...', SAVE_ICO, ' pl-other', () => savePlaylist());

        // 열린 카세트 문이 보이게: 목록 창은 데크 오른쪽에, 화면은 어둡게 하지 않는다
        const fxEl = door ? door.bay : (lp ? ui.artbox : (own ? own.el : null));

        if (fxEl) {

            const r = fxEl.getBoundingClientRect();
            const wrap = m.box.parentElement;
            const bw = Math.min(420, window.innerWidth - r.right - 24);

            if (bw >= 260) {

                wrap.classList.add('side');
                m.box.style.width = bw + 'px';
                m.box.style.marginLeft = Math.round(r.right + 14) + 'px';
                m.box.style.marginTop = Math.max(12, Math.round(r.top + r.height / 2 - 150)) + 'px';
                m.box.style.maxHeight = (window.innerHeight - 24 - Math.max(12, Math.round(r.top + r.height / 2 - 150))) + 'px';

            } else if (window.innerHeight - r.bottom >= 220) {

                // 옆자리가 없으면 (휴대폰 세로) 데크 아래쪽에, 데크는 어둡게 하지 않는다
                const top = Math.round((door ? door.hole.getBoundingClientRect().bottom : r.bottom) + 8);

                wrap.classList.add('below');
                wrap.style.paddingTop = top + 'px';
                wrap.style.setProperty('--deck', top + 'px');
                m.box.style.maxHeight = (window.innerHeight - top - 12) + 'px';

            }

        }

    }


    async function savePlaylist() {

        if (state.files.length === 0) {

            toast('저장할 곡이 없습니다');

            return;

        }

        // 안드로이드: 이름 묻기 · 저장 폴더(음악/cocoNut/재생목록)는 앱 쪽이 맡는다
        if (api.android) {

            const r = await api.plSave(state.files.map((f) => ({ name: f.name, type: f.type, path: f.path, link: f.link, len: f.len })));

            if (r) {

                toast(r.ok ? '재생목록 "' + r.name + '" 저장 (' + r.count + '곡)' : r.error, 5000);

            }

            return;

        }

        // 폴더는 묻지 않고 이름만: 내 음악\cocoNut\재생목록 에 저장 (같은 이름이면 덮어씀)
        const name = await askName('재생목록 저장 <small>내 음악\\cocoNut\\재생목록</small>', '내 재생목록', '저장');

        if (name === null) {

            return;

        }

        const r = await api.plSave(state.files.map((f) => ({ name: f.name, type: f.type, path: f.path, link: f.link, len: f.len })), name);

        if (!r) {

            return;

        }

        toast(r.ok ? '재생목록 "' + r.name + '" 저장 (' + r.count + '곡)' : r.error, 5000);

    }


    async function loadPlaylist() {

        const list = await api.plList();

        // 저장해 둔 것이 없으면 바로 파일 고르기
        if (!list.length) {

            applyPlaylist(await api.plLoad());

            return;

        }

        const pick = await choosePlaylist(list);

        if (pick === 'other') {

            applyPlaylist(await api.plLoad());

        } else if (pick) {

            applyPlaylist(await api.plLoadFile(pick));

        }

    }


    function applyPlaylist(r) {

        if (!r) {

            return;

        }

        if (!r.ok) {

            toast(r.error, 6000);

            return;

        }

        if (r.items.length === 0) {

            toast('불러올 곡이 없습니다' + (r.missing ? ' (없는 파일 ' + r.missing + '개)' : ''), 6000);

            return;

        }

        // 지금 목록을 통째로 바꾼다 (테이프를 갈아 끼우듯)
        playSeq++;

        if (state.mode !== 'radio') {

            engine.stop();
            state.deck = 'stop';

        }

        picks.clear();
        state.files = r.items.map((t) => ({ name: t.name, url: t.url || '', path: t.path, type: t.type, len: t.len || 0, link: t.link || '' }));
        state.current = 0;

        for (const f of state.files) {

            if (f.type !== 'YT' && !f.len) {

                probeDuration(f);

            }

        }

        if (state.mode === 'radio') {

            setMode(state.files[0].type === 'YT' ? 'yt' : 'mp3');

        }

        renderList();
        update();
        save();
        toast('재생목록 "' + r.name + '" 불러옴 (' + state.files.length + '곡' + (r.missing ? ', 없는 파일 ' + r.missing + '개 제외' : '') + ')', 6000);

    }


    // -----------------------------------------------------------
    // 끌어다 놓기: 탐색기의 MP3 · 폴더 · 재생목록 파일, 브라우저의 유튜브 링크
    // -----------------------------------------------------------

    window.addEventListener('dragover', (e) => {

        e.preventDefault();

        // 목록 안에서 줄을 옮기는 중이 아니면 '복사' 표시
        if (!rowDrag) {

            e.dataTransfer.dropEffect = 'copy';
            document.body.classList.add('dropping');

        }

    });

    window.addEventListener('dragleave', (e) => {

        if (!e.relatedTarget) {

            document.body.classList.remove('dropping');

        }

    });

    window.addEventListener('drop', async (e) => {

        e.preventDefault();
        document.body.classList.remove('dropping');

        if (rowDrag) {

            return;

        }

        const files = e.dataTransfer.files;

        if (files && files.length) {

            const r = await api.filesDropped(files);

            if (r.playlist) {

                applyPlaylist(r.playlist);

            } else if (r.items.length) {

                if (state.mode === 'radio') {

                    setMode('mp3');

                }

                addTracks(r.items);

            } else {

                toast('음악 파일(mp3 · wav · flac · ogg · m4a), 폴더, 재생목록(m3u8)만 넣을 수 있습니다', 4000);

            }

            return;

        }

        const text = (e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('text/plain') || '').split(/\r?\n/)[0].trim();

        if (isLink(text)) {

            state.url = text;
            showLink(text);
            playLink();

        }

    });


    if (api.onPlMenu) {

        api.onPlMenu((what) => {

            if (what === 'save') {

                savePlaylist();

            } else {

                loadPlaylist();

            }

        });

    }


    // 새 버전 받는 중 표시
    if (api.onUpdMsg) {

        api.onUpdMsg((text) => toast(text, text ? 60000 : 1));

    }


    if (api.onCoverMenu) {

        api.onCoverMenu((what) => {

            if (what === 'pick') {

                pickCover();

            } else {

                resetCover();

            }

        });

    }


    function showCover(url) {

        if (!ui.cover) {

            return;

        }

        if (url) {

            ui.cover.src = url;
            ui.cover.classList.remove('hidden');
            ui.cover.parentNode.classList.add('has');

        } else {

            ui.cover.removeAttribute('src');
            ui.cover.classList.add('hidden');
            ui.cover.parentNode.classList.remove('has');

        }

    }


    function fmt(t) {

        t = Math.max(0, Math.floor(t || 0));

        return ('0' + Math.floor(t / 60)).slice(-2) + ':' + ('0' + (t % 60)).slice(-2);

    }


    function icon(kind) {

        const svg = {
            skin: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#e9e9e9" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="2" width="18" height="20" rx="3"/><circle cx="12" cy="14" r="4"/><path d="M7 6h10"/></svg>',
            prev: '<svg width="20" height="18" viewBox="0 0 20 18"><rect x="2" y="2" width="3" height="14" fill="#fff"/><path d="M18 2v14L6 9z" fill="#fff"/></svg>',
            next: '<svg width="20" height="18" viewBox="0 0 20 18"><rect x="15" y="2" width="3" height="14" fill="#fff"/><path d="M2 2v14l12-7z" fill="#fff"/></svg>',
            search: '<svg width="18" height="18" viewBox="0 0 20 20"><circle cx="8.5" cy="8.5" r="6" fill="none" stroke="#fff" stroke-width="2.4"/><path d="M13 13l5 5" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/></svg>',
            radio: '<svg width="22" height="20" viewBox="0 0 24 22"><path d="M4 7L18 1.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><rect x="1.5" y="7" width="21" height="13.5" rx="2.5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="8" cy="13.8" r="3.6" fill="currentColor"/><path d="M14.5 11.5h5M14.5 15.5h5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
            note: '<svg width="20" height="22" viewBox="0 0 24 26"><path d="M9 20V4l12-3v16" fill="none" stroke="currentColor" stroke-width="2.4"/><ellipse cx="6" cy="20" rx="4" ry="3.2" fill="currentColor"/><ellipse cx="18" cy="17" rx="4" ry="3.2" fill="currentColor"/></svg>',
            yt: '<span class="ytico"><svg width="8" height="9" viewBox="0 0 8 9"><path d="M0 0l8 4.5L0 9z" fill="#fff"/></svg></span>',
            down: '<svg width="20" height="20" viewBox="0 0 20 20"><path d="M10 2v11M5 8l5 5 5-5M3 17h14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
            power: '<svg width="20" height="20" viewBox="0 0 20 20"><path d="M6.2 4.6a7 7 0 1 0 7.6 0" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M10 1.8v7" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
            folder: '<svg width="20" height="17" viewBox="0 0 18 15"><path d="M1 2h6l2 2h8v10H1z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>',
            list: '<svg width="18" height="15" viewBox="0 0 16 14"><path d="M5 2h10M5 7h10M5 12h10" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="1.5" cy="2" r="1.3" fill="currentColor"/><circle cx="1.5" cy="7" r="1.3" fill="currentColor"/><circle cx="1.5" cy="12" r="1.3" fill="currentColor"/></svg>',
            plus: '<svg width="16" height="16" viewBox="0 0 16 16"><path d="M8 2v12M2 8h12" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/></svg>',
            clearall: '<svg width="20" height="17" viewBox="0 0 20 17"><path d="M1 3h10M1 8h10M1 13h7" stroke="#fff" stroke-width="2" stroke-linecap="round"/><path d="M12.5 7.5l6 6M18.5 7.5l-6 6" stroke="#ff6a4d" stroke-width="2.3" stroke-linecap="round"/></svg>',
            trash: '<svg width="15" height="17" viewBox="0 0 15 17"><path d="M1 4h13M5 4V2h5v2M3 4l1 12h7l1-12" fill="none" stroke="#fff" stroke-width="1.8" stroke-linejoin="round"/></svg>',
            close: '<svg width="14" height="14" viewBox="0 0 14 14"><path d="M2 2l10 10M12 2L2 12" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>',
            play: '<svg width="14" height="16" viewBox="0 0 14 16"><path d="M1 1l12 7-12 7z" fill="#fff4d6"/></svg>'
        };

        return svg[kind] || '';

    }


    // 오래 걸리는 일 (유튜브 재생목록 · 믹스 불러오기 등): 화면 가운데에 돌아가는 표시
    // busy('글자') 로 보이고, busy(null) 로 숨긴다
    let busyEl = null;


    function busy(text) {

        if (!busyEl) {

            busyEl = document.createElement('div');
            busyEl.className = 'busy off';
            busyEl.innerHTML = '<div class="busyreel"></div><div class="busytext"></div>';
            document.body.appendChild(busyEl);

        }

        if (text) {

            busyEl.querySelector('.busytext').textContent = text;
            busyEl.classList.remove('off');

        } else {

            busyEl.classList.add('off');

        }

    }


    function toast(text, ms) {

        state.msg = text;

        clearTimeout(msgTimer);

        msgTimer = setTimeout(() => {

            state.msg = '';
            update();

        }, ms || 3500);

        update();

    }


    // -----------------------------------------------------------
    // 라디오 다이얼
    // -----------------------------------------------------------

    // 눈금판을 줄인 스킨: 원래 좌표 → 화면 좌표
    function dialX(x) {

        const d = skin && skin.dial;

        return d && d.k ? d.ox + (x - d.ox) * d.k : x;

    }


    function dialUnX(x) {

        const d = skin && skin.dial;

        return d && d.k ? d.ox + (x - d.ox) / d.k : x;

    }


    function amToX(f) {

        return dialX(amToRawX(f));

    }


    // 스킨마다 AM 숫자 자리가 다르면 skin.dial.amXs 로 준다
    function amXs() {

        return (skin && skin.dial && skin.dial.amXs) || AM_XS;

    }


    function amToRawX(f) {

        const AM_XS = amXs();

        for (let i = 0; i < AM_KH.length - 1; i++) {

            if (f <= AM_KH[i + 1]) {

                return AM_XS[i] + (f - AM_KH[i]) / (AM_KH[i + 1] - AM_KH[i]) * (AM_XS[i + 1] - AM_XS[i]);

            }

        }

        return AM_XS[AM_XS.length - 1];

    }


    function xToAm(sx) {

        const x = dialUnX(sx);
        const AM_XS = amXs();

        for (let i = 0; i < AM_XS.length - 1; i++) {

            if (x <= AM_XS[i + 1]) {

                return AM_KH[i] + (x - AM_XS[i]) / (AM_XS[i + 1] - AM_XS[i]) * (AM_KH[i + 1] - AM_KH[i]);

            }

        }

        return 1600;

    }


    // 목록(찾은 채널)에 있는 방송만 나온다: 목록에 없는데 소리가 나면 이상하므로
    function currentStation() {

        const list = window.STATIONS[state.band].filter((st) => state.found.some((f) => f.band === state.band && f.freq === st.freq));
        const cur = state.band === 'FM' ? state.fm : state.am;
        const tol = state.band === 'FM' ? 0.15 : 10;

        for (const s of list) {

            if (Math.abs(s.freq - cur) <= tol) {

                return s;

            }

        }

        return null;

    }


    // 방송국 목록 (FM 다음 AM)
    function allStations() {

        return window.STATIONS.FM.map((s) => ({ band: 'FM', st: s })).concat(window.STATIONS.AM.map((s) => ({ band: 'AM', st: s })));

    }


    // 찾은 채널 중 지금 맞춰진 것
    function currentFound() {

        const cur = state.band === 'FM' ? state.fm : state.am;

        return state.found.findIndex((f) => f.band === state.band && Math.abs(f.freq - cur) < (f.band === 'FM' ? 0.05 : 1));

    }


    function deleteFound() {

        const i = currentFound();

        if (i < 0) {

            toast(state.found.length ? '삭제할 채널을 목록에서 고르세요' : '찾은 채널이 없습니다');

            return;

        }

        const f = state.found[i];

        state.found.splice(i, 1);
        toast(f.name + ' 삭제', 2500);
        renderList();
        save();

    }


    // 채널 찾기: 바늘이 끝에서 끝까지 훑으며, 실제로 방송이 잡히는 채널만 목록에 넣는다
    async function scanChannels() {

        if (state.scanning) {

            state.scanning = false;

            return;

        }

        if (state.mode !== 'radio') {

            setMode('radio');

        }

        const band = state.band;
        const list = window.STATIONS[band].slice().sort((a, b) => a.freq - b.freq);
        const lo = band === 'FM' ? 88 : 531;
        const hi = band === 'FM' ? 108 : 1602;
        const step = band === 'FM' ? 0.1 : 9;
        const wait = (ms) => new Promise((r) => setTimeout(r, ms));
        let added = 0;
        let next = 0;

        state.scanning = true;
        stopRadio();
        engine.resume();
        engine.setNoise(1);

        for (let f = lo; f <= hi + 0.001 && state.scanning; f += step) {

            f = band === 'FM' ? Math.round(f * 10) / 10 : f;

            if (band === 'FM') {

                state.fm = f;

            } else {

                state.am = f;

            }

            state.msg = '채널 찾는 중... ' + band + ' ' + (band === 'FM' ? f.toFixed(1) : f);
            update();

            // 방송국 주파수에 닿으면 실제로 잡히는지 확인
            while (next < list.length && list[next].freq <= f + 0.001) {

                const st = list[next];

                next++;

                if (Math.abs(st.freq - f) > 0.001) {

                    continue;

                }

                engine.setNoise(0.4);
                state.msg = '확인 중: ' + st.name;
                update();

                const r = await api.radioCheck(st.src);

                if (r && r.ok && !state.found.some((x) => x.band === band && x.freq === st.freq)) {

                    state.found.push({ band: band, freq: st.freq, name: st.name, src: st.src });
                    state.found.sort((a, b) => (a.band === b.band ? a.freq - b.freq : (a.band === 'FM' ? -1 : 1)));
                    added++;
                    renderList();

                }

                engine.setNoise(1);

            }

            await wait(band === 'FM' ? 22 : 35);

        }

        const stopped = !state.scanning;

        state.scanning = false;
        state.msg = '';
        save();

        const first = state.found.find((x) => x.band === band);

        if (first) {

            tuneTo(first.band, first.freq);

        } else {

            tuneRadio();

        }

        toast(stopped ? '채널 찾기를 멈췄습니다' : (added ? band + ' 채널 ' + added + '개를 찾았습니다' : '새로 찾은 채널이 없습니다'), 4000);

    }


    function tuneTo(band, freq) {

        state.band = band;

        if (band === 'FM') {

            state.fm = freq;

        } else {

            state.am = freq;

        }

        setMode('radio');
        renderList();

    }


    // 다음 / 이전 방송국 (되감기 · 빨리감기 키, 다이얼 없는 스킨)
    function currentByFreq(f) {

        return window.STATIONS[f.band].find((s) => s.freq === f.freq) || { freq: f.freq, name: f.name, src: f.src };

    }


    // 누르는 순간만 키에 불이 들어오게
    function flashKey(k) {

        const el = ui.keys && ui.keys[k];

        if (el) {

            el.classList.add('down');
            setTimeout(() => el.classList.remove('down'), 180);

        }

    }


    function stepStation(dir) {

        const list = state.found.length ? state.found.map((f) => ({ band: f.band, st: currentByFreq(f) })) : allStations();
        const cur = currentStation();
        let i = list.findIndex((x) => x.band === state.band && x.st === cur);

        if (i < 0) {

            i = dir > 0 ? -1 : 0;

        }

        i = (i + dir + list.length) % list.length;
        tuneTo(list[i].band, list[i].st.freq);

    }


    function tuneRadio() {

        if (state.mode !== 'radio' || !state.power) {

            engine.setNoise(0);
            stopRadio();

            return;

        }

        if (state.scanning) {

            return;

        }

        const st = currentStation();

        if (st && st.src) {

            // 같은 방송을 이미 듣고 있으면 다시 연결하지 않는다
            if (radioSrc === st.src && !engine.el.paused) {

                return;

            }

            radioSrc = st.src;
            engine.setNoise(0.12);
            state.msg = '';

            // 안드로이드는 앱 안에서 방송 소리를 이어 붙여 준다 (api.radioUrl)
            const url = api.radioUrl ? api.radioUrl(st.src) : 'proxy://radio/?id=' + encodeURIComponent(st.src) + '&t=' + Date.now();

            radioPlay(url, st);

        } else {

            stopRadio();
            engine.resume();
            engine.setNoise(1);

        }

    }


    // 라디오 재생: 15초 안에 소리가 안 나오면 실패로 본다
    // 안드로이드는 실패하면 앱이 직접 소리를 풀어 주는 예비 방식으로 한 번 더
    async function radioPlay(url, st) {

        const wait = (ms) => new Promise((r) => setTimeout(() => r(false), ms));

        let ok = await Promise.race([engine.play(url), wait(15000)]);

        if (radioSrc !== st.src) {

            return;

        }

        if (!ok && api.pcmUrl) {

            logWarn('라디오 재생 실패 ' + st.name + mediaError());
            ok = await Promise.race([engine.play(api.pcmUrl(url)), wait(20000)]);

            if (radioSrc !== st.src) {

                return;

            }

        }

        engine.setNoise(0);

        if (!ok) {

            logWarn('라디오 연결 실패 ' + st.name + mediaError());
            toast(st.name + ' 연결에 실패했습니다 (인터넷 연결 확인)' + mediaError(), 5000);

        }

    }


    // 재생기가 알려 준 실패 이유 (문제 찾기용)
    function mediaError() {

        const e = engine.el.error;

        return e ? ' [' + e.code + (e.message ? ' ' + e.message : '') + ']' : '';

    }


    function logWarn(text) {

        if (api.logWarn) {

            api.logWarn(text);

        }

    }


    function stopRadio() {

        if (radioSrc) {

            radioSrc = '';
            engine.pause();
            api.radioStop();

        }

    }


    function tune(dir) {

        if (state.band === 'FM') {

            state.fm = Math.max(88, Math.min(108, Math.round((state.fm + dir * 0.1) * 10) / 10));

        } else {

            state.am = Math.max(531, Math.min(1602, state.am + dir * 9));

        }

        // 돌리는 동안에는 화면만 바꾸고, 소리(방송 연결)는 멈춘 뒤에 바꾼다
        if (state.mode !== 'radio') {

            setMode('radio');

        } else {

            update();

            clearTimeout(tuneTimer);

            tuneTimer = setTimeout(() => {

                tuneRadio();
                save();

            }, 180);

        }

    }


    // 노브: 마우스로 잡고 돌리기 + 휠
    // onTurn(각도) 에 돌린 만큼의 각도(도)를 넘겨 준다
    function knob(k, label, onTurn, wheelDeg) {

        const box = [k.x, k.y, k.s, k.s];

        // 입체 노브: 바닥 그림자(고정) → 돌아가는 금속 → 빛 · 그늘(고정)
        if (k.shadow) {

            mk('div', 'knobshadow', box);

        }

        // 노브 둘레 테 (그림자 · 테 · 눈금): 바탕에 굽지 않고 따로 띄워서, 최대화로 비율이 바뀌어도 둥글게
        if (k.ring) {

            const c = k.s / 2;
            const ring = img(k.ring, [k.x + c - k.ringS / 2, k.y + c - k.ringS / 2, k.ringS, k.ringS], 'knobring');

            ring.style.transform = 'scale(var(--cx,1),var(--cy,1))';

        }

        const el = img(k.img, box, 'knob');

        if (k.shade) {

            img(k.shade, box, 'knobshade');

        }

        let mark = null;

        if (k.mark) {

            mark = mk('div', 'knobmark' + (k.small ? ' small' : ''), box);

        }

        const area = mk('div', 'knobarea', box);

        area.title = label;
        area.setAttribute('role', 'slider');
        area.setAttribute('aria-label', label);

        const angleAt = (e) => {

            const r = area.getBoundingClientRect();

            return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) * 180 / Math.PI;

        };

        area.addEventListener('mousedown', (e) => {

            if (e.button !== 0) {

                return;

            }

            e.preventDefault();
            e.stopPropagation();

            let last = angleAt(e);

            el.classList.add('turning');

            if (mark) {

                mark.classList.add('turning');

            }

            const move = (ev) => {

                const a = angleAt(ev);
                let d = a - last;

                if (d > 180) {

                    d -= 360;

                } else if (d < -180) {

                    d += 360;

                }

                last = a;
                onTurn(d);

            };

            const up = () => {

                window.removeEventListener('mousemove', move);
                window.removeEventListener('mouseup', up);
                el.classList.remove('turning');

                if (mark) {

                    mark.classList.remove('turning');

                }

            };

            window.addEventListener('mousemove', move);
            window.addEventListener('mouseup', up);

        });

        area.addEventListener('wheel', (e) => {

            if (e.ctrlKey) {

                return;

            }

            e.preventDefault();
            onTurn(e.deltaY < 0 ? wheelDeg : -wheelDeg);

        });

        return { el: el, mark: mark };

    }


    function rotate(k, deg) {

        // 최대화로 가로세로 비율이 달라져도 노브는 둥글게 돈다
        const t = 'scale(var(--cx,1),var(--cy,1)) rotate(' + Math.round(deg) + 'deg)';

        if (k.mark) {

            // 표시 점이 있는 노브: 금속 빛 반사는 조명이라 그대로 두고 점만 돈다 (진짜 노브처럼, 흔들림 없음)
            k.el.style.transform = 'scale(var(--cx,1),var(--cy,1))';
            k.mark.style.transform = t;

        } else {

            k.el.style.transform = t;

        }

    }


    // -----------------------------------------------------------
    // 재생
    // -----------------------------------------------------------

    function fixTrack(f) {

        const t = Object.assign({}, f);

        if (t.type !== 'YT' && t.path) {

            // 안드로이드는 휴대폰 파일 주소 방식이 달라서 api.fileUrl 로 만든다
            if (api.fileUrl) {

                t.url = api.fileUrl(t.path);

            } else {

                t.url = 'proxy://file/?p=' + encodeURIComponent(t.path);

            }

        }

        // 링크를 잃은 유튜브 항목은 주소 칸에 남은 링크를 쓴다
        if (t.type === 'YT' && !t.link && t.url && isYoutube(t.url)) {

            t.link = t.url;

        }

        return t;

    }


    let playSeq = 0;     // 마지막으로 누른 재생 번호 (늦게 온 결과 무시용)


    async function playIndex(i) {

        if (state.files.length === 0) {

            toast('재생목록에 MP3를 추가하세요');

            return;

        }

        engine.resume();
        state.current = Math.max(0, Math.min(i, state.files.length - 1));
        picks.clear();

        const t = state.files[state.current];
        const my = ++playSeq;

        busy(null);

        if (state.mode === 'radio') {

            state.mode = t.type === 'YT' ? 'yt' : 'mp3';
            engine.setNoise(0);
            stopRadio();

        }

        let url = t.url;
        const t0 = Date.now();          // 곡을 여는 데 걸린 시간 (느릴 때 log.txt 에 남긴다)

        if (t.type === 'YT') {

            if (api.log) {

                api.log('유튜브 열기 시작 ' + (state.current + 1) + '번 : ' + t.name);

            }

            if (!t.link) {

                toast('이 유튜브 항목에는 링크가 없습니다. 링크를 다시 넣고 재생해 주세요', 6000);

                return;

            }

            showLink(t.link);
            api.ytPauseBrowser();

            // 미리 받아 둔 소리가 있으면 그 파일로 바로 (옮겨 듣기 가능)
            const tCache = Date.now();
            const waitMsg = setTimeout(() => {

                if (my === playSeq) {

                    toast('유튜브 연결 중...', 20000);

                }

            }, 300);
            const cached = await api.ytCacheGet(t.link);

            clearTimeout(waitMsg);

            if (cached && my === playSeq) {

                state.msg = '';

                const okc = await engine.play(cached);

                if (my === playSeq) {

                    state.deck = okc ? 'play' : 'stop';
                    update();

                    if (api.log) {

                        api.log('유튜브 재생 받아둔 파일 ' + (Date.now() - tCache) + 'ms ' + (okc ? 'OK' : '실패') + ' : ' + t.name);

                    }

                }

                if (okc) {

                    if (my === playSeq) {

                        prefetchAround(my);

                    }

                    return;

                }

            }

            // 미리 받아 둔 정보가 없을 때만 "연결 중" 을 보여 준다
            const ready = ytInfoCache.has(t.link) && Date.now() - ytInfoCache.get(t.link).at < YT_INFO_KEEP;

            if (!ready) {

                toast('유튜브 연결 중...', 20000);
                busy('유튜브 연결 중...');

            }

            const tInfo = Date.now();
            const info = await getYtInfo(t.link);

            if (my === playSeq) {

                busy(null);

            }

            ytTiming = { ready: ready, info: Date.now() - tInfo, start: Date.now() };

            // 기다리는 동안 다른 곡을 눌렀으면 이 결과는 버린다 (제목만 채움)
            if (info.ok && t.pending) {

                t.name = info.title;
                t.len = info.duration || t.len;
                delete t.pending;
                renderList();
                save();

            }

            if (my !== playSeq) {

                return;

            }

            if (!info.ok) {

                if (t.pending) {

                    t.name = '(열지 못함) ' + t.link;
                    delete t.pending;
                    renderList();
                    save();

                }

                toast(info.error, 6000);

                return;

            }

            url = info.url;
            t.len = info.duration || t.len;
            state.msg = '';

        }

        let ok = await engine.play(url);

        if (my !== playSeq) {

            return;

        }

        // 미리 받아 둔 유튜브 주소가 막혔으면 (HTTP 403 등) 주소를 새로 받아 한 번 더
        if (!ok && t.type === 'YT' && ytTiming && ytTiming.ready) {

            logWarn('미리 받은 유튜브 주소가 막힘, 새로 받기 : ' + t.name);
            ytInfoCache.delete(t.link);
            toast('유튜브 다시 연결 중...', 20000);
            busy('유튜브 다시 연결 중...');

            const info2 = await getYtInfo(t.link);

            if (my !== playSeq) {

                return;

            }

            busy(null);

            if (info2.ok) {

                url = info2.url;
                ok = await engine.play(url);

                if (my !== playSeq) {

                    return;

                }

                if (ok) {

                    toast('', 1);

                }

            }

        }

        // 휴대폰 화면이 이 소리(m4a 등 AAC)를 못 풀면, 앱이 직접 풀어서 한 번 더 (안드로이드)
        if (!ok && t.type !== 'YT' && api.pcmUrl && url) {

            logWarn('재생 실패 ' + t.name + mediaError());
            ok = await engine.play(api.pcmUrl(url));

            if (my !== playSeq) {

                return;

            }

            if (!ok) {

                logWarn('예비 재생도 실패 ' + t.name + mediaError());

            }

        }

        // 유튜브: 정보 받기 · 소리 열기에 걸린 시간을 log.txt 에 남긴다
        if (t.type === 'YT' && ytTiming && api.log) {

            api.log('유튜브 재생 미리받음=' + (ytTiming.ready ? 'O' : 'X') + ' 정보 ' + ytTiming.info + 'ms 열기 ' + (Date.now() - ytTiming.start) + 'ms ' + (ok ? 'OK' : '실패') + ' ' + String(url).slice(8, 16) + ' : ' + t.name);
            ytTiming = null;

        }

        // 유튜브 주소를 직접 못 열면 예비 방식(yt-dlp → MP3 흐름)으로 한 번 더
        // (휴대폰 앱에는 이 방식이 없다)
        if (!ok && t.type === 'YT' && t.link && !api.android) {

            toast('다른 방식으로 다시 연결 중...', 20000);
            ok = await engine.play('proxy://ytpipe/?u=' + encodeURIComponent(t.link));

            if (ok) {

                toast('', 1);

            }

        }

        if (t.type !== 'YT' && Date.now() - t0 > 1500) {

            logWarn('곡 열기 느림 ' + (Date.now() - t0) + 'ms ' + (ok ? 'OK' : '실패') + ' : ' + t.name);

        }

        state.deck = ok ? 'play' : 'stop';

        if (ok) {

            prefetchAround(my);

        }

        if (!ok) {

            toast((t.type === 'YT' ? '유튜브 소리를 열지 못했습니다. 잠시 후 다시 눌러 주세요' : '재생할 수 없는 파일입니다 (파일이 옮겨졌거나 지워졌는지 확인)') + mediaError(), 6000);

        }

        update();
        save();

    }


    // -----------------------------------------------------------
    // 유튜브 곡 정보 미리 받기
    // 곡이 재생되면 다음 곡 · 이전 곡의 정보를 미리 받아 두어
    // 이전 곡 · 다음 곡을 누르면 "유튜브 연결 중" 없이 바로 나오게 한다
    // -----------------------------------------------------------

    const ytInfoCache = new Map();
    const YT_INFO_KEEP = 90 * 60 * 1000;   // 유튜브 소리 주소는 몇 시간 뒤 막히므로 90분만 쓴다
    let shuffleNext = null;
    let ytTiming = null;                  // 정보 받기 · 소리 열기 시간 (log.txt 기록용)               // 섞어 듣기에서 다음에 틀 곡 (미리 정해 두고 미리 받는다)


    function getYtInfo(link) {

        const c = ytInfoCache.get(link);

        if (c && Date.now() - c.at < YT_INFO_KEEP) {

            return c.p;

        }

        const p = api.ytInfo(link).then((info) => {

            if (!info.ok) {

                ytInfoCache.delete(link);

            }

            return info;

        });

        ytInfoCache.set(link, { p: p, at: Date.now() });

        return p;

    }


    // 섞어 듣기: 미리 정해 둔 곡이 있으면 그 곡, 없으면 새로 고른다
    function shufflePick() {

        const n = state.files.length;
        let i = shuffleNext && state.files.indexOf(shuffleNext) >= 0 ? state.files.indexOf(shuffleNext) : -1;

        shuffleNext = null;

        if (i < 0 || i === state.current) {

            i = state.current;

            while (i === state.current) {

                i = Math.floor(Math.random() * n);

            }

        }

        return i;

    }


    function prefetchAround(my) {

        // 재생이 자리 잡은 뒤에 (지금 곡 소리를 받는 데 방해되지 않게)
        setTimeout(() => {

            if (my !== playSeq || state.mode === 'radio') {

                return;

            }

            const n = state.files.length;

            if (n < 2) {

                return;

            }

            const list = [];

            if (state.shuffle) {

                let k = state.current;

                while (k === state.current) {

                    k = Math.floor(Math.random() * n);

                }

                shuffleNext = state.files[k];
                list.push(shuffleNext);

            } else {

                list.push(state.files[(state.current + 1) % n]);

            }

            list.push(state.files[(state.current - 1 + n) % n]);

            // 소리를 통째로 미리 받는다 (20분 넘는 긴 영상은 빼고). 다음 곡부터 차례로.
            const links = [];

            for (const t of list) {

                if (t && t.type === 'YT' && t.link && !t.pending && !(t.len > 20 * 60) && !links.includes(t.link)) {

                    links.push(t.link);

                }

            }

            if (links.length && api.ytPrefetch) {

                api.ytPrefetch(links);

            }

        }, 1500);

    }


    function nextIndex() {

        if (state.repeat) {

            return state.current;

        }

        if (state.shuffle && state.files.length > 1) {

            return shufflePick();

        }

        return (state.current + 1) % Math.max(1, state.files.length);

    }


    // 이전 곡 / 다음 곡 버튼 (라디오에서는 이전 / 다음 채널)
    function skipTrack(dir) {

        if (state.mode === 'radio') {

            stepStation(dir);

            return;

        }

        const n = state.files.length;

        if (n === 0) {

            toast('재생목록에 곡이 없습니다');

            return;

        }

        // 곡이 3초 넘게 흘렀으면 이전 곡 대신 처음부터 다시
        if (dir < 0 && state.deck === 'play' && engine.el.currentTime > 3) {

            engine.seek(0);

            return;

        }

        let i = (state.current + dir + n) % n;

        if (dir > 0 && state.shuffle && n > 1) {

            i = shufflePick();

        }

        playIndex(i);

    }


    engine.el.addEventListener('ended', () => {

        if (state.mode !== 'radio') {

            playIndex(nextIndex());

        }

    });

    engine.el.addEventListener('loadedmetadata', () => {

        const t = state.files[state.current];

        if (t && isFinite(engine.el.duration)) {

            t.len = engine.el.duration;
            renderList();

        }

    });


    function press(key) {

        if (!state.power) {

            return;

        }

        // 이전 곡 · 다음 곡 (라디오에서는 이전 · 다음 채널) - 누르는 순간만 불이 들어온다
        if (key === 'prev' || key === 'next') {

            skipTrack(key === 'prev' ? -1 : 1);
            flashKey(key);

            return;

        }

        // 라디오 중에는 되감기 · 빨리감기 = 이전 · 다음 방송국
        if (state.mode === 'radio' && (key === 'ff' || key === 'rew')) {

            stepStation(key === 'ff' ? 1 : -1);
            flashKey(key);

            return;

        }

        if (key === 'play') {

            if (state.mode === 'radio') {

                state.mode = 'mp3';
                engine.setNoise(0);

            }

            if (state.deck === 'pause' && engine.el.src) {

                engine.play();
                state.deck = 'play';

            } else {

                playIndex(state.current);

                return;

            }

        } else if (key === 'pause') {

            if (state.deck === 'play') {

                engine.pause();
                state.deck = 'pause';

            } else if (state.deck === 'pause') {

                engine.play();
                state.deck = 'play';

            }

        } else if (key === 'stop' || key === 'eject') {

            playSeq++;          // 연결 중이던 곡도 취소
            engine.stop();
            state.deck = 'stop';

            // 꺼내기 = 테이프 갈아 끼우기: 재생목록 불러오기 / 저장하기
            if (key === 'eject' && state.mode !== 'radio') {

                ejectMenu();

            }

        } else if (key === 'ff' || key === 'rew') {

            state.deck = state.deck === key ? 'play' : key;

        } else if (key === 'rec') {

            recordToggle();

        }

        update();

    }


    function setMode(m) {

        if (m === 'folder') {

            addFolder();

            return;

        }

        if (m === 'list') {

            togglePanel('list');

            return;

        }

        if (m === 'extract') {

            extract();

            return;

        }

        if (m === 'skin') {

            if (skin.portrait) {

                const ps = Object.keys(window.SKINS).filter((k) => window.SKINS[k].portrait);
                const cur = ps.indexOf(skinName());

                changeSkin(ps[(cur + 1) % ps.length]);

                return;

            }

            changeSkin(state.skin === 'skin1' ? 'skin2' : 'skin1');

            return;

        }

        const was = state.mode;

        state.mode = m;

        if (m === 'radio') {

            if (was !== 'radio') {

                engine.pause();

            }

            state.deck = 'stop';

        } else if (was === 'radio') {

            engine.setNoise(0);
            stopRadio();

        }

        // 유튜브 버튼: 유튜브 사이트 창을 띄운다
        if (m === 'yt') {

            api.ytBrowse(state.url).then((how) => {

                if (how === 'inside') {

                    toast('유튜브 창에서 영상을 고르면 링크 칸에 주소가 들어옵니다', 5000);

                } else {

                    toast('브라우저에서 영상 주소를 복사(Ctrl+C)하고 돌아오면 링크 칸에 자동으로 들어갑니다', 8000);

                }

            });

        }

        tuneRadio();

        if ((was === 'radio') !== (m === 'radio')) {

            renderList();

        }

        update();
        save();

    }


    // 전원 버튼: 켤 때는 바로 켜고, 끌 때는 프로그램을 끝낼지 묻는다
    function pressPower() {

        if (!state.power) {

            setPower(true);
            return;

        }

        if (document.querySelector('.quit-ask')) {

            return;

        }

        const back = document.createElement('div');

        back.className = 'pk-back quit-ask';
        back.innerHTML = '<div class="pk-askwin"><div class="pk-asktext">프로그램을 종료할까요?</div>'
            + '<div class="pk-btns"><span class="pk-gap"></span>'
            + '<button type="button" class="pk-btn" data-a="cancel">취소</button>'
            + '<button type="button" class="pk-btn" data-a="off">전원만 끄기</button>'
            + '<button type="button" class="pk-btn pk-ok" data-a="quit">종료</button></div></div>';
        document.body.appendChild(back);

        const done = (a) => {

            back.remove();
            document.removeEventListener('keydown', onKey, true);

            if (a === 'quit') {

                setPower(false);
                window.api.close();

            } else if (a === 'off') {

                setPower(false);

            }

        };

        const onKey = (e) => {

            if (e.key === 'Escape') {

                e.preventDefault();
                e.stopPropagation();
                done('cancel');

            } else if (e.key === 'Enter' && !(e.target && e.target.tagName === 'BUTTON')) {

                e.preventDefault();
                e.stopPropagation();
                done('quit');

            }

        };

        back.addEventListener('click', (e) => {

            const b = e.target.closest('button');

            if (b) {

                done(b.dataset.a);

            } else if (e.target === back) {

                done('cancel');

            }

        });

        document.addEventListener('keydown', onKey, true);
        back.querySelector('.pk-ok').focus();

    }


    function setPower(on) {

        state.power = on;

        if (!on) {

            engine.pause();
            engine.setNoise(0);
            state.deck = state.deck === 'play' ? 'pause' : state.deck;

        } else {

            tuneRadio();

        }

        update();

    }


    // -----------------------------------------------------------
    // 재생목록
    // -----------------------------------------------------------

    // 목록 꼬리표: 파일 끝 이름 (MP3, WAV, FLAC ...). 모르면 MP3
    function fileTag(name) {

        const m = /\.(mp3|wav|flac|ogg|m4a|aac|opus)$/i.exec(name || '');

        if (m) {

            return m[1].toUpperCase();

        }

        return 'MP3';

    }


    function probeDuration(t) {

        if (t.type !== 'MP3' || t.len) {

            return;

        }

        const a = new Audio();

        a.preload = 'metadata';
        a.src = t.url;

        a.addEventListener('loadedmetadata', () => {

            t.len = a.duration;
            renderList();
            save();

        });

    }


    function addTracks(list) {

        if (!list || list.length === 0) {

            return;

        }

        for (const t of list) {

            state.files.push({ name: t.name, url: t.url, path: t.path, type: t.type || 'MP3', len: t.len || 0, link: t.link || '' });
            probeDuration(state.files[state.files.length - 1]);

        }

        toast(list.length + '곡을 추가했습니다');
        renderList();
        save();

    }


    async function addFiles() {

        addTracks(await api.openFiles());

    }


    async function addFolder() {

        addTracks(await api.openFolder());

    }


    // 목록에서 고른 곡들 (재생 중인 곡과 따로) · Ctrl = 하나씩 더하기, Shift = 범위
    const picks = new Set();
    let pickAnchor = -1;


    function deleteCurrent() {

        if (state.files.length === 0) {

            return;

        }

        // 지울 곡: 고른 곡들, 없으면 지금 곡
        const gone = picks.size ? new Set([...picks].filter((t) => state.files.includes(t))) : new Set([state.files[state.current]]);
        const playing = state.files[state.current];
        const wasPlaying = state.deck === 'play' && state.mode !== 'radio';
        const playingGone = gone.has(playing);
        const first = state.files.findIndex((t) => gone.has(t));

        // 재생 중인 곡 앞에서 지워지는 곡 수 (번호를 그만큼 당긴다)
        const before = state.files.slice(0, state.current).filter((t) => gone.has(t)).length;

        state.files = state.files.filter((t) => !gone.has(t));
        picks.clear();

        if (playingGone) {

            state.current = Math.max(0, Math.min(state.current - before, state.files.length - 1));

            if (wasPlaying || state.files.length === 0) {

                engine.stop();
                state.deck = 'stop';

            }

        } else {

            state.current = Math.max(0, state.files.indexOf(playing));

        }

        // 다음에 지울 곡은 지운 자리의 곡 하나
        if (state.files.length) {

            const next = Math.min(first, state.files.length - 1);

            picks.add(state.files[next]);
            pickAnchor = next;

        }

        toast(gone.size > 1 ? gone.size + '곡을 지웠습니다' : '', gone.size > 1 ? 2500 : 1);
        renderList();
        update();
        save();

        // 재생 중인 그 곡을 지웠을 때만 다음 곡으로 넘어간다
        if (playingGone && wasPlaying && state.files.length > 0) {

            playIndex(state.current);

        }

    }


    // 재생목록 전체 삭제: 실수로 지우지 않게 3초 안에 한 번 더 눌러야 지운다
    let clearArmed = 0;

    function clearAll(btn) {

        const radio = state.mode === 'radio';
        const n = radio ? state.found.length : state.files.length;

        if (n === 0) {

            toast(radio ? '찾은 채널이 없습니다' : '재생목록이 비어 있습니다', 2000);

            return;

        }

        if (Date.now() - clearArmed > 3000) {

            clearArmed = Date.now();
            toast((radio ? '찾은 채널 ' : '재생목록 ') + n + '개를 모두 지우려면 한 번 더 누르세요', 3000);
            document.querySelectorAll('.pbtn[data-kind="clearall"]').forEach((b) => b.classList.add('on'));
            setTimeout(() => {

                document.querySelectorAll('.pbtn[data-kind="clearall"]').forEach((b) => b.classList.remove('on'));

            }, 3000);

            return;

        }

        clearArmed = 0;
        document.querySelectorAll('.pbtn[data-kind="clearall"]').forEach((b) => b.classList.remove('on'));

        if (radio) {

            state.found = [];

        } else {

            playSeq++;
            engine.stop();
            state.deck = 'stop';
            state.files = [];
            state.current = 0;
            picks.clear();
            pickAnchor = -1;

        }

        toast(n + '개를 모두 지웠습니다', 2500);
        renderList();
        update();
        save();

    }


    function pickRow(i, e) {

        const t = state.files[i];

        if (e && e.shiftKey && pickAnchor >= 0) {

            // 처음 고른 줄부터 여기까지
            const a = Math.min(pickAnchor, i);
            const b = Math.max(pickAnchor, i);

            if (!e.ctrlKey) {

                picks.clear();

            }

            for (let k = a; k <= b; k++) {

                picks.add(state.files[k]);

            }

        } else if (e && (e.ctrlKey || e.metaKey)) {

            if (picks.has(t)) {

                picks.delete(t);

            } else {

                picks.add(t);

            }

            pickAnchor = i;

        } else {

            picks.clear();
            picks.add(t);
            pickAnchor = i;

        }

        renderList();

    }


    function pickAll() {

        picks.clear();
        state.files.forEach((t) => picks.add(t));
        renderList();

    }


    function togglePanel(which) {

        if (which === 'list') {

            state.bigList = !state.bigList;
            state.eqOpen = false;
            state.lyrOpen = false;

        } else if (which === 'lyr') {

            state.lyrOpen = !state.lyrOpen;
            state.bigList = false;
            state.eqOpen = false;

        } else {

            state.eqOpen = !state.eqOpen;
            state.bigList = false;
            state.lyrOpen = false;

        }

        update();

    }


    // -----------------------------------------------------------
    // 유튜브
    // -----------------------------------------------------------

    function isYoutube(u) {

        return /(youtube\.com\/(watch\?|shorts\/|embed\/)|youtu\.be\/)/.test(u);

    }


    // 영상 없이 재생목록만 가리키는 유튜브 주소 (youtube.com/playlist?list=... , 믹스 RD... 포함)
    function isYtList(u) {

        return /youtube\.com\/playlist\?(.*&)?list=[\w-]+/i.test(String(u || ''));

    }


    // 링크로 재생 · 추출할 수 있는 사이트 (유튜브 + 공개 음원 · 영상 사이트)
    const LINK_SITES = /^https?:\/\/([\w-]+\.)*(soundcloud\.com|on\.soundcloud\.com|bandcamp\.com|vimeo\.com|tv\.naver\.com|naver\.me|tv\.kakao\.com|kakaotv\.daum\.net|play-tv\.kakao\.com|dailymotion\.com|mixcloud\.com)\//i;

    function isLink(u) {

        return isYoutube(u) || isYtList(u) || LINK_SITES.test(String(u || '').trim());

    }


    // 링크 칸에 넣을 수 있는 주소 (유튜브만 받는 스킨이면 유튜브만)
    function okLink(u) {

        if (skin && skin.yt && skin.yt.ytOnly) {

            return isYoutube(u) || isYtList(u);

        }

        return isLink(u);

    }


    // 붙여넣기 버튼: 복사해 둔 주소가 유튜브 링크일 때만 링크 칸에 넣는다
    async function pasteLink() {

        let text = '';

        try {

            text = ((await api.clipRead()) || '').trim();

        } catch (e) {

            text = '';

        }

        if (!text) {

            toast('복사한 링크가 없습니다 · 유튜브에서 링크를 복사하세요', 4000);

        } else if (/\s/.test(text) || !okLink(text)) {

            toast('유튜브 링크가 아니라서 붙여넣지 않았습니다', 4000);

        } else {

            lastClip = text;
            showLink(text);

            // 유튜브 재생목록 · 믹스: 붙여넣자마자 불러오기 시작 (돌아가는 표시가 바로 뜬다)
            if (isYtList(text)) {

                playYtList(text);

            } else if (api.android) {

                addLink(text);

            }

        }

    }


    // 목록 오른쪽 작은 표시: YT · SC(사운드클라우드) · WEB
    function linkTag(u) {

        if (isYoutube(u)) {

            return 'YT';

        }

        return /soundcloud/i.test(u || '') ? 'SC' : 'WEB';

    }


    // 브라우저에서 유튜브 주소를 복사하고 붐박스로 돌아오면 링크 칸에 자동으로 넣는다
    let lastClip = '';

    async function pasteFromClipboard() {

        let text = '';

        try {

            text = ((await api.clipRead()) || '').trim();

        } catch (e) {

            return;

        }

        if (!text || text === lastClip || /\s/.test(text) || !okLink(text)) {

            return;

        }

        lastClip = text;

        if (text !== state.url) {

            showLink(text);

            if (isYtList(text)) {

                // 유튜브 믹스 · 재생목록은 바로 불러오기 시작 (진행 표시가 곧바로 보이게)
                playYtList(text);

            } else if (api.android) {

                addLink(text);

            } else {

                toast('복사한 링크를 넣었습니다 · 링크 재생 또는 음원 추출을 누르세요', 6000);

            }

        }

    }


    window.addEventListener('focus', pasteFromClipboard);


    // 링크 칸에 지금 재생 중인(또는 고른) 유튜브 주소를 보여 준다
    // 사이트 이름 (링크 칸 표시용)
    const SITE_NAMES = [
        [/soundcloud/i, 'SoundCloud'],
        [/bandcamp/i, 'Bandcamp'],
        [/vimeo/i, 'Vimeo'],
        [/tv\.naver|naver\.me/i, '네이버TV'],
        [/kakao|daum/i, '카카오TV'],
        [/dailymotion/i, 'Dailymotion'],
        [/mixcloud/i, 'Mixcloud']
    ];


    function showSite() {

        if (!ui.site || !ui.url) {

            return;

        }

        const u = (state.url || '').trim();

        ui.url.classList.toggle('filled', isLink(u));

        if (ui.ytField) {

            ui.ytField.classList.toggle('filled', isLink(u));

        }

        if (!ui.site) {

            return;

        }

        const hit = !isYoutube(u) && isLink(u) ? SITE_NAMES.find((x) => x[0].test(u)) : null;

        ui.site.textContent = hit ? hit[1] : '';
        ui.site.classList.toggle('hidden', !hit);
        ui.url.style.paddingRight = hit ? '108px' : '';
        // 링크가 들어 있으면 앰버색 바탕
        ui.url.classList.toggle('filled', isLink(u));

    }


    // 휴대폰: 링크를 붙여넣으면 곧바로 재생목록 끝에 넣는다 (제목은 정보를 받으면 채운다)
    function addLink(link) {

        const id = videoId(link);
        const have = state.files.findIndex((f) => f.type === 'YT' && videoId(f.link) === id);

        if (id && have >= 0) {

            toast('이미 재생목록에 있는 곡입니다 (' + (have + 1) + '번)', 3000);

            return;

        }

        const t = { name: '불러오는 중... ' + link, type: 'YT', link: link, url: '', len: 0, pending: true };

        state.files.push(t);
        renderList();
        save();
        toast('재생목록에 넣었습니다 (' + state.files.length + '번)', 2500);

        // 새로 넣은 곡이 보이게 목록 맨 아래로
        [ui.list, ui.bigList].forEach((l) => {

            if (l) {

                l.scrollTop = l.scrollHeight;

            }

        });

        getYtInfo(link).then((info) => {

            if (!t.pending) {

                return;

            }

            if (info.ok) {

                t.name = info.title;
                t.len = info.duration || 0;

            } else {

                t.name = '(열지 못함) ' + link;

            }

            delete t.pending;
            renderList();
            save();

        });

    }


    function showLink(link) {

        if (!link) {

            return;

        }

        state.url = link;

        if (ui.url) {

            ui.url.value = link;
            showSite();

        }

        save();

    }


    // 알림창 · 잠금화면에 지금 나오는 곡을 알린다 (안드로이드). 바뀌었을 때만 보낸다
    function syncNowPlaying(on, radio, t) {

        if (!api.nowPlaying) {

            return;

        }

        const playing = on && !engine.el.paused;
        let name = '';
        let sub = '';

        if (radio) {

            const st = currentStation();

            name = st ? st.name : '라디오';
            sub = state.band + ' ' + (state.band === 'FM' ? state.fm.toFixed(1) + ' MHz' : state.am + ' kHz');

        } else if (t) {

            name = t.name;
            sub = t.type === 'YT' ? 'YouTube' : '내 음악';

        }

        // 다음 곡을 여는 중(deck=play 인데 잠깐 멈춤)에도 재생 서비스를 살려 둔다
        // (끊었다가 화면이 꺼진 채 다시 띄우면 안드로이드가 막는다: startForegroundService not allowed)
        const active = on && (playing || (radio ? radioSrc !== '' : state.deck === 'pause' || state.deck === 'play'));
        const key = name + '|' + sub + '|' + playing + '|' + active;

        if (ui.npKey === key) {

            return;

        }

        ui.npKey = key;
        api.nowPlaying(name || 'cocoNut MP3', sub, playing, active);

    }


    // 소리가 저절로 멈추거나(전화 등) 다시 나올 때도 알림창을 맞춘다
    engine.el.addEventListener('playing', () => update());
    engine.el.addEventListener('pause', () => update());


    // 알림창 · 잠금화면 · 이어폰 버튼 = 붐박스 버튼
    if (api.onMediaKey) {

        api.onMediaKey((k) => {

            if (!state.power) {

                return;

            }

            const radio = state.mode === 'radio';

            if (k === 'toggle') {

                k = engine.el.paused ? 'play' : 'pause';

            }

            if (k === 'pause') {

                if (radio) {

                    stopRadio();
                    update();

                } else if (state.deck === 'play') {

                    press('pause');

                }

            } else if (k === 'play') {

                if (radio) {

                    tuneRadio();
                    update();

                } else if (state.deck === 'pause') {

                    press('pause');

                } else {

                    press('play');

                }

            } else if (k === 'next' || k === 'prev' || k === 'stop') {

                press(k);

            }

        });

    }


    if (api.onYtUrl) {

        api.onYtUrl((link) => {

            showLink(link);
            toast('유튜브 주소를 받았습니다 · 재생을 누르면 붐박스로 들립니다', 4000);

        });

    }


    // -----------------------------------------------------------
    // 녹음: 지금 나오는 소리를 그대로 MP3 로
    // -----------------------------------------------------------

    function recordToggle() {

        if (recorder) {

            recorder.stop();

            return;

        }

        // 안드로이드: 재생 소리 / 마이크 중에 고른다
        if (api.recChoose) {

            api.recChoose().then((how) => {

                if (how === 'mic') {

                    recordMic();

                } else if (how === 'play') {

                    recordToApp();

                }

            });

            return;

        }

        // 안드로이드: 소리를 앱에 보내 m4a 로 저장
        if (api.recStart) {

            recordToApp();

            return;

        }

        const stream = engine.recordStream();

        if (!stream) {

            toast('먼저 소리를 재생하세요');

            return;

        }

        const chunks = [];
        const st = state.mode === 'radio' ? currentStation() : null;
        const t = state.files[state.current];
        const label = st ? st.name : (state.mode !== 'radio' && t ? t.name.replace(/\.(mp3|wav|flac|ogg|m4a|aac|opus)$/i, '') : '');

        recorder = new MediaRecorder(stream, { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 192000 });
        recorder.startedAt = Date.now();

        recorder.ondataavailable = (e) => {

            if (e.data.size > 0) {

                chunks.push(e.data);

            }

        };

        recorder.onstop = async () => {

            recorder = null;
            toast('녹음 파일 저장 중...', 20000);

            const buf = await new Blob(chunks, { type: 'audio/webm' }).arrayBuffer();
            const r = await api.saveRecording(buf, label);

            if (r.ok) {

                addTracks([r]);
                toast('녹음 저장: ' + r.name, 5000);

            } else {

                toast(r.error, 6000);

            }

        };

        recorder.start(1000);
        update();

    }


    async function recordToApp() {

        if (!engine.ctx || engine.el.paused) {

            toast('먼저 소리를 재생하세요');

            return;

        }

        const st = state.mode === 'radio' ? currentStation() : null;
        const t = state.files[state.current];
        const label = st ? st.name : (t ? t.name.replace(/\.(mp3|m4a)$/i, '') : '');
        const r = await api.recStart(engine.ctx.sampleRate, 2, label);

        if (!r || !r.ok) {

            toast(r ? r.error : '녹음을 시작하지 못했습니다', 6000);

            return;

        }

        const stopPcm = engine.recordPcm((b64) => api.recData(b64));

        recorder = {

            startedAt: Date.now(),

            stop: async () => {

                stopPcm();
                recorder = null;
                update();
                busy('녹음 파일 저장 중...');

                const s = await api.recStop();

                busy(null);

                if (s && s.ok) {

                    addTracks([s]);
                    toast('녹음 저장 (음악/cocoNut): ' + s.name, 6000);

                } else {

                    toast(s ? s.error : '녹음 저장 실패', 6000);

                }

            }

        };

        toast('● 녹음 시작 · 녹음 버튼을 다시 누르면 저장', 3000);
        update();

    }


    // 안드로이드: 마이크 녹음 (목소리 · 주변 소리) → 음악/cocoNut 에 m4a
    async function recordMic() {

        const r = await api.micStart();

        if (!r || !r.ok) {

            toast(r ? r.error : '마이크 녹음을 시작하지 못했습니다', 6000);

            return;

        }

        recorder = {

            startedAt: Date.now(),

            stop: async () => {

                recorder = null;
                update();
                busy('녹음 파일 저장 중...');

                const s = await api.micStop();

                busy(null);

                if (s && s.ok) {

                    addTracks([s]);
                    toast('녹음 저장 (음악/cocoNut): ' + s.name, 6000);

                } else {

                    toast(s ? s.error : '녹음 저장 실패', 6000);

                }

            }

        };

        toast('● 마이크 녹음 시작 · 녹음 버튼을 다시 누르면 저장', 3000);
        update();

    }


    // -----------------------------------------------------------
    // 도움말 (F1)
    // -----------------------------------------------------------

    const HELP = [
        ['창 옮기기', '붐박스 몸체를 마우스로 끌기'],
        ['크기 조절', 'Ctrl + 마우스 휠 (비율 그대로)'],
        ['스킨 변경', '스킨 변경 버튼 또는 오른쪽 버튼 메뉴'],
        ['최소화 · 최대화 · 종료', '위쪽 작은 ─ / □ / ✕ 버튼 (처음 실행은 최대 크기)'],
        ['붙여넣기', '유튜브 링크 칸에서 오른쪽 버튼 또는 Ctrl+V'],
        ['재생 · 일시정지', 'Space'],
        ['앞뒤로 5초', '← →'],
        ['볼륨', '볼륨 노브를 잡고 돌리기 · 휠 · ↑ ↓'],
        ['앨범 사진 (스킨 2)', '사진 칸 더블클릭 또는 오른쪽 버튼 메뉴 · 사진 칸 오른쪽 버튼: 원래대로'],
        ['주파수', '튜닝 노브를 잡고 돌리기 · 휠 · ▲ ▼ 버튼 · 눈금판 클릭'],
        ['여러 곡 지우기', 'Ctrl+누르기 = 하나씩 더 고르기 · Shift+누르기 = 범위 · Ctrl+A = 전체 · 휴지통 또는 Delete 키로 한 번에 삭제'],
        ['끌어다 놓기', 'MP3 · 폴더 · 재생목록(m3u8)을 프로그램 위에 놓으면 추가 · 유튜브 링크를 놓으면 재생 · 목록 줄을 끌어 순서 바꾸기'],
        ['재생목록 저장', 'EJECT(꺼내기) 버튼 또는 메뉴(☰) → 재생목록 저장하기/불러오기 · Ctrl+S 저장, Ctrl+O 불러오기 · M3U8 파일이라 다른 플레이어에서도 열림'],
        ['채널 찾기', '라디오에서 돋보기 버튼 → 잡히는 방송만 목록에 저장 · 목록 누르면 재생 · 휴지통으로 삭제 · 되감기/빨리감기 = 이전/다음 채널'],
        ['유튜브', 'YouTube 버튼 → 브라우저에서 영상 주소 복사(Ctrl+C) → 붐박스로 돌아오면 링크 칸에 자동 입력 → 재생'],
        ['음원 추출', '링크가 들어간 상태에서 음원 추출(MP3)'],
        ['녹음', '녹음 버튼: 시작 / 다시 누르면 멈추고 MP3 저장'],
        ['가사', '표시창의 가사 버튼 또는 L 키 · 노래에 맞춰 줄이 따라감 · 가사 창에서 F1 을 누르면 자세한 설명'],
        ['이퀄라이저', '톱니 버튼 → 10밴드 EQ, 프리셋'],
        ['저장 폴더', '음원 추출 때 저장 창에서 고르기 (파일 이름은 영상 제목이 미리 들어감) (기본: 내 음악\\Boombox Player) · 오른쪽 버튼 메뉴에서 열기 / 바꾸기'],
        ['도움말', 'F1 (닫기: F1 또는 Esc)']
    ];


    // 가사 창이 열려 있을 때 F1
    const HELP_LYRICS = [
        ['가사 보기', '표시창의 가사 버튼 · L 키 · 오른쪽 버튼 메뉴 (닫기: L 또는 Esc)'],
        ['어디서 가져오나', '음악 파일 옆의 같은 이름 .lrc → 음악 파일 안에 든 가사 → 같은 이름 .txt 순서로 저절로 찾음'],
        ['노래 따라가기', '시간이 든 가사는 지금 부르는 줄이 주황색으로 켜지고 가운데로 옴 · 시간이 없는 가사는 휠로 넘겨 보기'],
        ['줄 누르기', '그 줄부터 바로 듣기 (시간이 든 가사만)'],
        ['휠로 넘기기', '앞뒤 가사 보기 · 4초 뒤 다음 줄이 되면 지금 부르는 줄로 돌아옴'],
        ['인터넷에서 찾기', '곡 제목 · 가수로 무료 가사 저장소(LRCLIB)에서 찾음 · 다른 곡 가사가 나오면 한 번 더 눌러 다음 가사로'],
        ['자동으로 찾기', '아래 칸에 표시해 두면 가사 없는 곡을 틀 때마다 저절로 찾음 (가사 창이 열려 있을 때만) · 곡 제목과 가수가 LRCLIB 로 보내짐'],
        ['파일 열기', '가지고 있는 가사 파일(.lrc · .txt)을 이 곡에 붙이기'],
        ['가사 빼기', '인터넷이나 파일로 붙인 가사를 이 곡에서 빼기 (음악 파일은 건드리지 않음)'],
        ['빨리 · 늦게', '가사가 노래와 안 맞을 때 0.5초씩 당기거나 미루기 · 곡마다 기억함'],
        ['유튜브 곡', '영상 제목으로 찾음 · 앞에 긴 화면이 있는 영상은 [늦게] 로 맞추기'],
        ['라디오', '라디오에서는 가사가 나오지 않음']
    ];


    function toggleHelp(show) {

        const open = show !== undefined ? show : !ui.help;

        if (ui.help) {

            ui.help.remove();
            ui.help = null;

        }

        if (!open) {

            return;

        }

        const p = skin.panel;
        // 휴대폰: 화면 전체에 큰 글자로, 손가락 사용법
        const phone = !!api.helpRows;
        const box = phone ? mk('div', 'helpbox phone', null, document.body) : mk('div', 'helpbox', [p[0], p[1], p[2], p[3]]);
        let html = '<div class="helphead"><b>' + (state.lyrOpen ? '도움말 · 가사' : '도움말') + '</b><span>' + (phone ? '누르면 닫기' : 'F1 · Esc 로 닫기') + '</span></div><table>';

        for (const h of (state.lyrOpen ? (api.helpLyrics || HELP_LYRICS) : (phone ? api.helpRows : HELP))) {

            html += '<tr><th>' + h[0] + '</th><td>' + h[1] + '</td></tr>';

        }

        box.innerHTML = html + '</table>';
        box.addEventListener('click', () => toggleHelp(false));
        ui.help = box;

    }


    if (api.onHelp) {

        api.onHelp(() => toggleHelp());

    }


    // 유튜브 영상 번호 (주소 모양이 달라도 같은 영상인지 알아보기 위해)
    function videoId(u) {

        if (!isYoutube(u)) {

            // 다른 사이트는 주소 자체로 구분
            return String(u || '').trim().split('#')[0];

        }

        const m = String(u || '').match(/(?:v=|youtu\.be\/|shorts\/|embed\/|live\/)([\w-]{6,})/);

        return m ? m[1] : '';

    }


    async function playLink() {

        const link = state.url.trim();

        // 무엇을 눌렀는지 기록 (휴대폰에서 링크 재생이 안 될 때 원인 찾기)
        if (api.log) {

            api.log('링크 재생 누름: ' + (link || '(빈 칸)') + ' / 모드 ' + state.mode);

        }

        // 링크 칸이 비어 있으면: 목록에서 고른 곡(없으면 지금 곡)이 유튜브 · 링크 곡이면 그 곡을 재생
        if (!link) {

            const pick = picks.size === 1 ? state.files.indexOf([...picks][0]) : state.current;
            const t = state.files[pick];

            if (t && t.type === 'YT') {

                if (state.mode === 'radio') {

                    state.mode = 'yt';
                    stopRadio();
                    renderList();

                }

                playIndex(pick);

                return;

            }

        }

        if (!isLink(link)) {

            toast('유튜브 · 사운드클라우드 · 밴드캠프 · 네이버TV · 카카오TV · 비메오 링크를 넣어 주세요', 5000);

            return;

        }

        if (isYtList(link)) {

            playYtList(link);

            return;

        }

        // 이미 목록에 있는 영상이면 새로 넣지 않고 그 곡을 재생한다
        const id = videoId(link);
        const have = state.files.findIndex((f) => f.type === 'YT' && videoId(f.link) === id);

        if (id && have >= 0) {

            if (state.mode === 'radio') {

                state.mode = 'yt';
                stopRadio();
                renderList();

            }

            playIndex(have);

            return;

        }

        if (state.mode === 'radio') {

            stopRadio();

        }

        // 정보를 기다리지 않고 목록에 바로 넣는다 (제목은 정보를 받으면 채운다)
        state.files.push({ name: '불러오는 중... ' + link, type: 'YT', link: link, url: '', len: 0, pending: true });
        state.mode = 'yt';
        state.msg = '';
        engine.setNoise(0);

        renderList();
        update();
        save();

        playIndex(state.files.length - 1);

    }


    // 유튜브 재생목록 · 믹스 링크: 곡들을 목록에 모두 넣고 첫 곡부터 재생
    async function playYtList(link) {

        toast('유튜브 재생목록 불러오는 중...', 60000);
        busy('유튜브 재생목록 불러오는 중...');

        // 믹스(list=RD영상번호) · v= 가 있는 링크는 첫 곡을 이미 알 수 있다:
        // 목록을 받는 동안 첫 곡 주소도 같이 받아 두면 목록이 오자마자 소리가 난다
        const seed = (/[?&]v=([\w-]{11})/.exec(link) || /[?&]list=RD([\w-]{11})/.exec(link) || [])[1];

        if (seed) {

            getYtInfo('https://www.youtube.com/watch?v=' + seed);

        }

        const r = await api.ytList(link);

        busy(null);

        if (!r.ok) {

            toast(r.error, 6000);

            return;

        }

        if (state.mode === 'radio') {

            stopRadio();

        }

        let first = -1;
        let added = 0;

        for (const en of r.entries) {

            const have = state.files.findIndex((f) => f.type === 'YT' && videoId(f.link) === en.id);

            if (have >= 0) {

                if (first < 0) {

                    first = have;

                }

                continue;

            }

            state.files.push({ name: en.title, type: 'YT', link: en.link || 'https://www.youtube.com/watch?v=' + en.id, url: '', len: en.duration });
            added++;

            if (first < 0) {

                first = state.files.length - 1;

            }

        }

        state.mode = 'yt';
        engine.setNoise(0);
        renderList();
        save();
        toast('재생목록에서 ' + added + '곡을 넣었습니다', 3000);

        if (first >= 0) {

            playIndex(first);

        }

    }


    async function extract() {

        const link = state.url.trim();

        if (!isLink(link)) {

            toast('추출할 링크를 넣어 주세요 (유튜브 · 사운드클라우드 · 밴드캠프 · 네이버TV · 카카오TV · 비메오)', 5000);

            return;

        }

        if (state.extracting >= 0) {

            return;

        }

        if (isYtList(link)) {

            toast('재생목록 링크는 추출할 수 없습니다. 영상 하나의 링크를 넣어 주세요', 5000);

            return;

        }

        state.extracting = 0;
        update();

        // 목록에 이미 있는 영상이면 그 제목을 파일 이름으로 쓴다
        const id = videoId(link);
        const have = state.files.find((f) => f.type === 'YT' && !f.pending && videoId(f.link) === id);

        if (!have) {

            toast('영상 제목 확인 중...', 20000);

        }

        const r = await api.ytExtract(link, have ? have.name : '');

        toast('', 1);

        state.extracting = -1;

        if (r.ok) {

            addTracks([r]);
            toast('음원 추출 완료: ' + r.name, 5000);

        } else {

            toast(r.error, 6000);

        }

    }


    // 예비 방식 소리를 다 받으면, 같은 자리에서 그 파일로 바꿔 튼다
    // (흘려 받는 소리는 옮겨 듣기가 안 되므로 - 진행바 · 되감기 · 빨리감기용)
    if (api.onYtCached) {

        api.onYtCached((link, url) => {

            const t = state.files[state.current];
            const el = engine.el;

            if (!t || t.type !== 'YT' || t.link !== link || state.mode === 'radio') {

                return;

            }

            // 이미 옮겨 듣기가 되는 소리면 그대로 둔다 (흘려 받는 소리는 끝이 '무한'으로 나온다)
            const canSeek = el.seekable.length > 0 && isFinite(el.seekable.end(0)) && el.seekable.end(0) > 1;

            if (canSeek && !el.src.startsWith('proxy://ytpipe')) {

                return;

            }

            const pos = el.currentTime || 0;
            const going = !el.paused;

            el.addEventListener('loadedmetadata', () => {

                el.currentTime = Math.min(pos, (el.duration || pos) - 0.2);

            }, { once: true });

            el.src = url;

            if (going) {

                engine.play();

            }

        });

    }


    if (api.onYtProgress) {

        api.onYtProgress((pct) => {

            if (state.extracting >= 0) {

                state.extracting = pct;
                update();

            }

        });

    }


    // -----------------------------------------------------------
    // 설정 저장
    // -----------------------------------------------------------

    function save() {

        clearTimeout(saveTimer);

        saveTimer = setTimeout(() => {

            api.saveSettings({
                skin: state.skin,
                pskin: state.pskin,
                pskinV: 2,
                band: state.band,
                fm: state.fm,
                am: state.am,
                repeat: state.repeat,
                shuffle: state.shuffle,
                volume: state.volume,
                gains: state.gains,
                eqOn: state.eqOn,
                preset: state.preset,
                lyricsAuto: state.lyricsAuto,
                current: state.current,
                found: state.found,
                files: state.files.map((f) => ({ name: f.name, url: f.url, path: f.path, type: f.type, len: f.len, link: f.link }))
            });

        }, 500);

    }


    // -----------------------------------------------------------
    // 화면 만들기 (스킨 좌표표 → 요소)
    // -----------------------------------------------------------

    function build() {

        skin = window.SKINS[skinName()];
        document.body.classList.toggle('portrait', !!skin.portrait);
        stage.innerHTML = '';
        ui = {};
        stage.style.width = skin.width + 'px';
        stage.style.height = skin.height + 'px';

        // 본체 이미지: 끌어서 창 이동
        ui.body = img('skin.webp', [0, 0, skin.width, skin.height], 'skin');
        ui.body.addEventListener('mousedown', (e) => {

            if (e.button === 0) {

                api.dragStart();

            }

        });

        ui.cones = skin.cones.map((c) => img(c.img, [c.x, c.y, c.s, c.s], 'cone'));

        if (skin.badge) {

            const b = img('badge.png', [skin.badge.x, skin.badge.y, skin.badge.w, skin.badge.h]);

            b.alt = 'cocoNut MP3';
            b.style.filter = 'drop-shadow(0 1px 1px rgba(0,0,0,.35))';
            b.style.pointerEvents = 'none';

        }

        // 앨범 사진 칸: 클릭하면 사진을 골라 칸 크기에 맞게(가운데 기준 잘라 채움) 넣는다
        if (skin.art) {

            const box = mk('button', 'artbox', skin.art);

            ui.artbox = box;

            box.type = 'button';
            box.title = '더블클릭: 앨범 사진 바꾸기 · 오른쪽 버튼: 원래 사진으로';
            box.setAttribute('aria-label', '앨범 사진 바꾸기');
            ui.cover = mk('img', 'cover hidden', [0, 0, skin.art[2], skin.art[3]], box);
            ui.cover.alt = '';
            ui.cover.draggable = false;

            // 스킨 그림의 앨범 자리를 덮는 기본 사진 (있을 때만)
            if (skin.artImg) {

                const def = mk('img', 'artdef', [0, 0, skin.art[2], skin.art[3]], box);

                def.src = skin.dir + skin.artImg;
                def.alt = '';
                def.draggable = false;
                box.insertBefore(def, ui.cover);

            }

            // 더블클릭: 사진 바꾸기 · 오른쪽 버튼: 원래 사진
            box.addEventListener('dblclick', pickCover);

            box.addEventListener('contextmenu', (e) => {

                e.preventDefault();
                e.stopPropagation();
                resetCover();

            });

            api.coverGet().then(showCover);

        }

        // 버전 표시 (cocoNut MP3 근처)
        if (skin.version && api.version) {

            const v = mk('div', 'verlabel', [skin.version.x, skin.version.y, skin.version.w]);

            v.textContent = 'Ver ' + api.version;
            v.style.fontSize = skin.version.size + 'px';
            v.style.textAlign = skin.version.left ? 'left' : (skin.version.right ? 'right' : 'center');

        }

        // 데크 버튼
        ui.keys = {};

        const keyNames = { rec: '녹음', play: '재생', pause: '일시정지', stop: '정지', rew: '되감기', ff: '빨리감기', eject: '꺼내기 (재생목록 불러오기 · 저장)', prev: '이전 곡', next: '다음 곡' };

        for (const k of Object.keys(skin.keys)) {

            ui.keys[k] = hot(skin.keys[k], keyNames[k], () => press(k));

            // 눌림 효과: 키 부분 그림을 따로 깔아 두고, 눌리면 아래로 내려가게 한다
            const kb = skin.keys[k];
            const key = ui.keys[k];

            key.classList.add('key');
            key.style.backgroundImage = 'url(' + skin.dir + 'skin.webp)';
            key.style.backgroundSize = skin.width + 'px ' + skin.height + 'px';
            key.style.setProperty('--bx', -kb[0] + 'px');
            key.style.setProperty('--by', -kb[1] + 'px');

            // 눌리면 기호(▶ ■ ◀◀ 등)에 불이 들어온다 (불빛 그림이 없는 스킨은 건너뛴다)
            if (skin.keyGlow !== false) {

                const g = document.createElement('img');

                g.className = 'kglow';
                g.src = skin.dir + 'glow-' + k + '.png';
                g.alt = '';
                g.draggable = false;
                key.appendChild(g);

            }

        }

        // 전원
        if (skin.modePanel) {

            mk('div', 'mpanel', skin.modePanel);

        }

        if (skin.powerButton) {

            // 전원 버튼을 코드로 그린다 (스킨 1)
            const pb = mk('button', 'mb' + (skin.powerButton[3] > 50 ? ' sq' : ' left'), skin.powerButton);

            pb.type = 'button';
            pb.innerHTML = icon('power') + '<span>전원</span>';
            pb.addEventListener('click', () => pressPower());

        } else {

            hot(skin.power, '전원', () => pressPower());

        }

        if (skin.powerLed) {

            ui.powerLed = mk('div', 'lit', [skin.powerLed[0], skin.powerLed[1], 12, 12]);

        }

        if (skin.powerLedOff) {

            const p = skin.powerLedOff;

            ui.ledOff = mk('div', '', [p[0], p[1], p[2], p[2]]);
            ui.ledOff.style.borderRadius = '50%';
            ui.ledOff.style.background = 'radial-gradient(circle at 40% 35%, #5a4a3a, #1b1612)';

        }

        // 전원 버튼에 불이 켜진 채 그려진 스킨: 꺼졌을 때 회색 버튼 그림을 덮는다
        if (skin.powerOff) {

            ui.ledOff = img(skin.powerOff.img, skin.powerOff.box);
            ui.ledOff.style.pointerEvents = 'none';

        }

        // 데크 버튼이 한 벌 더 그려진 스킨 (카세트 아래 ◀◀ ■ ▶ ❚❚ ▶▶)
        if (skin.deckKeys) {

            for (const k of Object.keys(skin.deckKeys)) {

                hot(skin.deckKeys[k], keyNames[k], () => press(k)).classList.add('dkey');

            }

        }

        // 모드 버튼
        ui.modes = {};

        for (const m of skin.modes) {

            let b;

            if (skin.imageModes) {

                // 스킨 그림에 버튼이 그려져 있으면 투명 단추만 얹고, 켜지면 테두리에 불
                b = hot(m.box, m.label, null);
                b.classList.add('mlit');

                // 그림의 영어 글자를 지운 버튼: 한글 이름을 그 자리에 쓴다
                if (m.ko) {

                    const t = mk('span', 'mko', null, b);

                    t.textContent = m.ko;
                    t.style.left = (m.tx - m.box[0]) + 'px';
                    t.style.fontSize = (skin.modeFont || 22) + 'px';

                }

            } else {

                b = mk('button', 'mb' + (m.sq ? ' sq' : '') + (m.left ? ' left' : '') + (m.box[2] < 120 && !m.sq ? ' narrow' : ''), m.box);
                b.type = 'button';
                b.innerHTML = (m.icon ? icon(m.icon) : '') + '<span' + (m.small ? ' style="font:600 15px \'Bahnschrift SemiCondensed\',sans-serif"' : '') + '>' + m.label + '</span>';

            }

            b.addEventListener('click', () => {

                // 다른 모드에서 라디오를 누르면 FM 부터 켠다
                if (m.id === 'radio' && state.mode !== 'radio') {

                    state.band = 'FM';

                }

                setMode(m.id);

            });
            ui.modes[m.id] = b;

        }

        // 그림에 그려진 메뉴(≡) · 설정(톱니) 버튼
        if (skin.menuButton) {

            hot(skin.menuButton, '메뉴', () => api.showMenu());

        }

        if (skin.eqButton) {

            hot(skin.eqButton, '이퀄라이저', () => togglePanel('eq'));

        }

        // 스킨 변경 버튼 (모드 줄에 자리가 없는 스킨)
        if (skin.skinButton) {

            const b = mk('button', 'mb skinbtn', skin.skinButton);

            b.type = 'button';
            b.textContent = '스킨 변경';
            b.title = '스킨 변경';
            b.addEventListener('click', () => setMode('skin'));

        }

        // FM / AM
        ui.bands = {};

        if (skin.bands) {

            for (const k of Object.keys(skin.bands)) {

                let b;

                if (skin.imageBands) {

                    b = hot(skin.bands[k], k, null);
                    b.classList.add('mlit');

                } else {

                    b = mk('button', 'mb band' + (skin.bands[k][2] < 60 ? ' small' : ''), skin.bands[k]);
                    b.type = 'button';
                    b.textContent = k;

                }

                b.addEventListener('click', () => {

                    state.band = k;
                    setMode('radio');

                });
                ui.bands[k] = b;

            }

        }

        ui.bands2 = {};

        for (const k of Object.keys(skin.bands2 || {})) {

            const b = hot(skin.bands2[k], k, () => {

                state.band = k;
                setMode('radio');

            });

            b.classList.add('mlit');
            ui.bands2[k] = b;

        }

        // 주파수 표시창 (FM 98.0 MHz)
        if (skin.freq) {

            ui.freq = mk('div', 'freqlcd', skin.freq.box);
            ui.freq.innerHTML = '<span class="fb"></span><span class="fv"></span><span class="fu"></span>';

        }

        // 다이얼 바늘
        if (skin.dial) {

            const d = skin.dial.box;
            const wrap = mk('div', '', d);

            wrap.style.overflow = 'hidden';
            wrap.style.borderRadius = '6px';
            ui.pointer = mk('div', 'pointer', null, wrap);
            ui.dialHot = hot([0, 0, d[2], d[3]], '다이얼을 눌러 주파수 맞추기', (e) => {

                const px = e.offsetX + d[0];

                if (state.band === 'FM') {

                    state.fm = Math.round(Math.max(88, Math.min(108, 88 + (px - skin.dial.fm0) / skin.dial.fmStep)) * 10) / 10;

                } else {

                    const xs = amXs();

                    state.am = Math.max(531, Math.min(1602, Math.round(xToAm(Math.max(dialX(xs[0]), Math.min(dialX(xs[xs.length - 1]), px))) / 9) * 9));

                }

                setMode('radio');

            }, wrap);
            ui.dialDim = mk('div', 'dim', [0, 0, d[2], d[3]], wrap);

        }

        // 튜닝 노브: 한 칸(FM 0.1MHz, AM 9kHz)에 12도
        if (skin.tuningKnob) {

            let acc = 0;

            ui.tKnob = knob(skin.tuningKnob, '튜닝 노브 (잡고 돌리기, 휠)', (d) => {

                acc += d;

                while (acc >= 12) {

                    acc -= 12;
                    tune(1);

                }

                while (acc <= -12) {

                    acc += 12;
                    tune(-1);

                }

            }, 12);

            if (skin.tuneDown) {

                hot(skin.tuneDown, '주파수 내리기', () => tune(-2));
                hot(skin.tuneUp, '주파수 올리기', () => tune(2));

            }

        }

        // 볼륨 노브: 270도에 0~100
        if (skin.volumeKnob) {

            ui.vKnob = knob(skin.volumeKnob, '볼륨 (잡고 돌리기, 휠)', (d) => {

                volAcc += d / 2.7;

                if (Math.abs(volAcc) >= 1) {

                    const step = Math.trunc(volAcc);

                    volAcc -= step;
                    setVolume(state.volume + step);
                    toast('볼륨 ' + state.volume, 1200);

                }

            }, 8.1);

        }

        // 볼륨 글자 (스킨 1)
        if (skin.volumeLabel) {

            const v = mk('div', 'vlabel', [skin.volumeLabel.x, skin.volumeLabel.y, skin.volumeLabel.w]);

            v.textContent = 'VOLUME';

        }

        // 튜닝 글자 (스킨 1, VOLUME 과 같은 줄)
        if (skin.tuningLabel) {

            const t = mk('div', 'vlabel', [skin.tuningLabel.x, skin.tuningLabel.y, skin.tuningLabel.w]);

            t.textContent = 'TUNING';

        }

        // 창 최소화 / 최대화 / 닫기 버튼
        if (skin.winButtons) {

            const m = mk('button', 'winbtn', skin.winButtons.min);

            m.type = 'button';
            m.title = '최소화';
            m.setAttribute('aria-label', '최소화');
            m.innerHTML = '<svg width="12" height="12" viewBox="0 0 12 12"><path d="M2 9h8" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>';
            m.addEventListener('click', () => api.minimize());

            if (skin.winButtons.max) {

                const x = mk('button', 'winbtn', skin.winButtons.max);

                x.type = 'button';
                x.title = '최대화 / 원래 크기';
                x.setAttribute('aria-label', '최대화');
                x.innerHTML = '<svg width="12" height="12" viewBox="0 0 12 12"><rect x="2" y="2" width="8" height="8" fill="none" stroke="#fff" stroke-width="1.8"/></svg>';
                x.addEventListener('click', () => api.maximize());

            }

            const c = mk('button', 'winbtn close', skin.winButtons.close);

            c.type = 'button';
            c.title = '종료';
            c.setAttribute('aria-label', '종료');
            c.innerHTML = '<svg width="12" height="12" viewBox="0 0 12 12"><path d="M2.5 2.5l7 7M9.5 2.5l-7 7" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>';
            c.addEventListener('click', () => api.close());

        }

        // 겹쳐 보이는 화면 (세로 스킨 2: 카세트 자리에 유튜브 링크 · 재생목록)
        if (skin.screen) {

            ui.screen = mk('div', 'layer hidden', [0, 0, skin.width, skin.height]);
            mk('div', 'screenbg', skin.screen.box, ui.screen);
            ui.screenList = mk('div', 'layer', [0, 0, skin.width, skin.height], ui.screen);

            // 유튜브 링크 칸 · 버튼은 따로 (카세트가 보이게 작은 판 위에)
            ui.screenYt = mk('div', 'layer hidden', [0, 0, skin.width, skin.height]);

            for (const b of skin.screen.ytBg || []) {

                mk('div', 'screenbg', b, ui.screenYt);

            }

            // ytBg 가 없으면 유튜브 줄은 그림에 늘 보이는 자리에 둔다
            layer = skin.screen.ytBg ? ui.screenYt : null;

        }

        // 유튜브 바
        let y = skin.yt;

        // 휴대폰 앱 가로 스킨: 그림에 있는 음원 추출 버튼을 지우고,
        // 링크 재생 버튼을 그 자리(오른쪽 끝)로 옮기고, 링크 칸을 그만큼 넓힌다
        if (api.android && y.extract && !y.drawn && y.field) {

            y = noExtract(y);

        }

        // 링크 상자: 스킨 그림의 네모 칸을 덮고 둥근 사각으로 다시 그린다 (링크 그림 · ✕ 포함)
        if (y.field) {

            const f = y.field;
            const cover = mk('div', 'ytback', [f[0] - 2, f[1] - 2, f[2] + 4, f[3] + 4]);

            cover.style.background = y.fieldBack;
            ui.ytField = mk('div', 'ytfield', f);

            const lx = Math.round((y.input[0] - f[0]) / 2 - 10);
            const cx = Math.round(Math.min(y.clear[0] + y.clear[2] / 2, f[0] + f[2] - 20) - f[0] - 7);

            ui.ytField.innerHTML = '<svg style="left:' + lx + 'px;top:' + Math.round(f[3] / 2 - 10) + 'px" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#3a3a3a" stroke-width="2.2" stroke-linecap="round">'
                + '<path d="M10 14a4.5 4.5 0 0 0 6.4 0l3.2-3.2a4.5 4.5 0 0 0-6.4-6.4l-1.2 1.2"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3.2 3.2a4.5 4.5 0 0 0 6.4 6.4l1.2-1.2"/></svg>'
                + '<svg style="left:' + cx + 'px;top:' + Math.round(f[3] / 2 - 7) + 'px" width="14" height="14" viewBox="0 0 14 14">'
                + '<path d="M2 2l10 10M12 2L2 12" stroke="#2a2a2a" stroke-width="2" stroke-linecap="round"/></svg>';

        }

        // 두 줄 링크 칸 (긴 주소도 다 보이게)
        ui.url = mk(y.lines > 1 ? 'textarea' : 'input', 'yt' + (y.field ? ' onfield' : ''), y.input);

        // 음원 추출 진행 막대 (링크 칸 위에 겹쳐 보인다)
        // 진행 막대는 링크 칸 안쪽에만 (✕ 버튼과 겹치지 않게)
        const xr = Math.min(y.input[0] + y.input[2], y.clear[0]) - 8;

        ui.xbar = mk('div', 'xbar hidden', [y.input[0] + 2, y.input[1] + 2, xr - y.input[0] - 2, y.input[3] - 4]);
        ui.xfill = mk('div', 'xfill', null, ui.xbar);
        ui.xtext = mk('span', 'xtext', null, ui.xbar);
        if (ui.url.tagName === 'INPUT') {

            ui.url.type = 'text';

        } else {

            ui.url.rows = y.lines;
            ui.url.spellcheck = false;

        }

        // 예제 글자는 보이지 않게: 비어 있으면 회색, 링크가 들어오면 앰버색 (style.css input.yt.filled)
        ui.url.placeholder = '';
        ui.url.value = state.url;
        ui.url.setAttribute('aria-label', '유튜브 링크');
        // 링크 칸 오른쪽 작은 표시: 어느 사이트 링크인지 (유튜브가 아닐 때만)
        ui.site = mk('span', 'sitechip hidden', [Math.min(y.input[0] + y.input[2], y.clear[0]) - 104, y.input[1] + 4, 96, y.input[3] - 8]);

        // 링크 칸에 붙여넣기: 링크면 칸에 있던 글자(지금 곡의 링크 등)를 지우고 새 링크로 바꾼다
        // (재생 중에는 지금 곡 링크가 칸에 있어서, 그 뒤에 이어 붙으면 새 링크가 안 들어갔다)
        // 믹스 · 재생목록이면 바로 불러오기 시작
        ui.url.addEventListener('paste', (e) => {

            const pasted = ((e.clipboardData && e.clipboardData.getData('text')) || '').trim();

            if (isLink(pasted) && !/\s/.test(pasted)) {

                e.preventDefault();
                ui.url.value = pasted;

            }

            setTimeout(() => {

                const v = ui.url.value.trim();

                state.url = v;
                showSite();

                if (isYtList(v)) {

                    lastClip = v;
                    playYtList(v);

                } else if (api.android && okLink(v)) {

                    lastClip = v;
                    state.url = v;
                    showSite();
                    addLink(v);

                }

            }, 0);

        });

        ui.url.addEventListener('input', () => {

            state.url = ui.url.value;
            showSite();

        });
        ui.url.addEventListener('keydown', (e) => {

            if (e.key === 'Enter') {

                e.preventDefault();
                playLink();

            }

        });
        // 유튜브 링크만 받는 스킨: 링크 칸에 다른 글을 붙여넣지 못하게
        if (y.ytOnly) {

            ui.url.addEventListener('paste', (e) => {

                const t = ((e.clipboardData && e.clipboardData.getData('text')) || '').trim();

                if (!okLink(t)) {

                    e.preventDefault();
                    toast('유튜브 링크가 아니라서 붙여넣지 않았습니다', 4000);

                }

            });

        }

        let pb = null;

        if (y.paste) {

            pb = hot(y.paste, '붙여넣기', pasteLink);

            pb.classList.add('ytb');
            pb.innerHTML = '<svg width="22" height="24" viewBox="0 0 22 24"><rect x="3" y="4" width="16" height="18" rx="2.5" fill="none" stroke="#fff" stroke-width="2"/><rect x="7" y="1.5" width="8" height="5" rx="1.5" fill="#2a2a2c" stroke="#fff" stroke-width="1.8"/></svg><span>붙여넣기</span>';

        }

        const clr = hot(y.clear, '링크 지우기', () => {

            state.url = '';
            ui.url.value = '';
            showSite();

        });
        // 휴대폰 앱에는 음원 추출이 없다: 링크 재생 버튼을 추출 자리까지 넓힌다
        const noExt = !!api.android && y.extract;
        const playBox = noExt ? [y.play[0], y.play[1], y.extract[0] + y.extract[2] - y.play[0], y.play[3]] : y.play;
        const ytPlay = hot(playBox, '링크 재생', playLink);

        showSite();

        // 추출 자리가 없는 스킨(세로 스킨) 이나 휴대폰 앱이면 추출 버튼을 만들지 않는다
        const ytExt = (api.android || !y.extract) ? null : hot(y.extract, '음원 추출 (MP3)', extract);

        if (y.settings) {

            hot(y.settings, '이퀄라이저', () => togglePanel('eq'));

        }

        // 그림에 버튼이 없는 스킨: 코드로 그린다
        if (y.drawn) {

            clr.classList.add('ytb');
            clr.innerHTML = icon('close');

            // 링크 칸 · ✕ · 붙여넣기를 한 상자로: 바깥 테 하나, 버튼 모서리는 각지게
            if (y.joined) {

                const right = Math.max(...[y.clear, y.paste, y.play].filter(Boolean).map((b) => b[0] + b[2]));

                mk('div', 'ytjoin', [y.input[0], y.input[1], right - y.input[0], y.input[3]]);
                ui.url.classList.add('joined');
                clr.classList.add('joined');

                if (pb) {

                    pb.classList.add('joined');

                }

            }
            ytPlay.classList.add('ytb');

            if (y.joined) {

                ytPlay.classList.add('joined');

            }

            ytPlay.innerHTML = icon('play') + '<span>링크 재생</span>';

            // 두 줄 링크 상자: 버튼은 아이콘 없이 글자를 두 자씩 위아래로 (좁게)
            if (y.joined && y.lines > 1) {

                ytPlay.innerHTML = '<span>링크<br>재생</span>';

                if (pb) {

                    pb.innerHTML = '<span>붙여<br>넣기</span>';

                }

            }

            if (ytExt) {

                ytExt.classList.add('ytb', 'ext');
                ytExt.innerHTML = icon('down') + '<span>음원 추출 (MP3)</span>';

            }

        }

        layer = null;

        // 표시창
        const L = skin.lcd;

        if (L.big) {

            ui.bigTime = mk('span', 'lcd-text mono' + (L.bigTime.hide ? ' hidden' : ''), [L.bigTime.x, L.bigTime.y]);
            ui.bigTime.style.cssText += 'color:#ffb12e;font-size:' + L.bigTime.size + 'px;letter-spacing:2px;text-shadow:0 0 12px rgba(255,160,40,.7)';

            // 라디오일 때: 큰 주파수 숫자 위에서 휠 · 끌기로 주파수 맞추기 (튜닝 노브가 없는 스킨)
            if (!skin.tuningKnob) {

                const tz = mk('div', 'tunezone', [L.bigTime.x - 10, L.bigTime.y - 4, 320, L.bigTime.size + 14]);
                let dragX = null;
                let dragAcc = 0;

                ui.tuneZone = tz;
                tz.title = '주파수 맞추기: 휠을 굴리거나 좌우로 끌기';

                tz.addEventListener('wheel', (e) => {

                    e.preventDefault();
                    tune(e.deltaY < 0 ? 1 : -1);

                }, { passive: false });

                tz.addEventListener('pointerdown', (e) => {

                    dragX = e.clientX;
                    dragAcc = 0;
                    tz.setPointerCapture(e.pointerId);

                });

                tz.addEventListener('pointermove', (e) => {

                    if (dragX === null) {

                        return;

                    }

                    dragAcc += e.clientX - dragX;
                    dragX = e.clientX;

                    while (dragAcc >= 10) {

                        dragAcc -= 10;
                        tune(1);

                    }

                    while (dragAcc <= -10) {

                        dragAcc += 10;
                        tune(-1);

                    }

                });

                const end = () => {

                    dragX = null;

                };

                tz.addEventListener('pointerup', end);
                tz.addEventListener('pointercancel', end);

            }
            ui.title = mk('span', 'lcd-text', [L.title.x, L.title.y, L.title.w]);
            ui.title.style.cssText += 'color:#f2f2f2;font-size:' + L.title.size + 'px';
            ui.artist = mk('span', 'lcd-text', [L.artist.x, L.artist.y, 380]);
            ui.artist.style.cssText += 'color:#ffbf4a;font-size:16px';
            ui.album = mk('span', 'lcd-text', [L.album.x, L.album.y, 380]);
            ui.album.style.cssText += 'color:#ffbf4a;font-size:16px';
            ui.elapsed = mk('span', 'lcd-text mono', [L.elapsed.x, L.elapsed.y]);
            ui.elapsed.style.cssText += 'color:#e6e6e6;font-size:19px';
            ui.total = mk('span', 'lcd-text mono', [L.total.x, L.total.y]);
            ui.total.style.cssText += 'color:#e6e6e6;font-size:19px';

        } else {

            const t = L.title;
            const row = mk('div', '', [t.x, t.y, t.w, t.h]);

            row.style.cssText += 'display:flex;align-items:center;gap:12px;color:#ececec;font-size:' + t.size + 'px;white-space:nowrap';
            // 음표는 줄어들지 않게 (곡명이 길면 음표가 점처럼 찌그러졌음)
            row.innerHTML = '<svg width="24" height="26" viewBox="0 0 24 26" style="flex:none"><path d="M9 20V4l12-3v16" fill="none" stroke="#e6e6e6" stroke-width="2.2"/><ellipse cx="6" cy="20" rx="4" ry="3.2" fill="#e6e6e6"/><ellipse cx="18" cy="17" rx="4" ry="3.2" fill="#e6e6e6"/></svg>';
            ui.title = mk('span', '', null, row);
            ui.title.style.cssText = 'overflow:hidden;text-overflow:ellipsis;flex:1;min-width:0';
            if (L.time) {

                ui.time = mk('span', 'lcd-text mono', [L.time.x, L.time.y, 160]);
                ui.time.style.cssText += 'color:#e2e2e2;font-size:' + L.time.size + 'px';

            }

            if (L.elapsed) {

                // 스킨 2 처럼: 진행바 왼쪽에 현재 시간, 오른쪽에 전체 시간
                ui.elapsed = mk('span', 'lcd-text mono', [L.elapsed.x, L.elapsed.y]);
                ui.elapsed.style.cssText += 'color:#e6e6e6;font-size:' + L.elapsed.size + 'px';
                ui.total = mk('span', 'lcd-text mono', [L.total.x, L.total.y, L.total.w]);
                ui.total.style.cssText += 'color:#e6e6e6;text-align:right;font-size:' + L.total.size + 'px';

            }

        }

        // 진행바 (눌러서 이동)
        const P = L.progress;

        ui.prog = mk('div', '', [P.x, P.y, P.w, 8]);
        ui.prog.style.cssText += 'border-radius:4px;background:linear-gradient(180deg,#222,#3b3b3b);box-shadow:inset 0 1px 2px rgba(0,0,0,.8);cursor:pointer;-webkit-app-region:no-drag';
        ui.progFill = mk('div', '', null, ui.prog);
        ui.progFill.style.cssText = 'height:100%;width:0;border-radius:4px;background:linear-gradient(180deg,#ffc35a,#e08a17);box-shadow:0 0 6px rgba(255,160,40,.6)';
        ui.progKnob = mk('div', '', null, ui.prog);
        ui.progKnob.style.cssText = P.glow
            ? 'position:absolute;top:-7px;left:0;width:22px;height:22px;margin-left:-11px;border-radius:50%;background:radial-gradient(circle at 40% 35%,#fff6dc,#ffbf47 45%,#c97a12);box-shadow:0 0 10px rgba(255,170,50,.8)'
            : 'position:absolute;top:-8px;left:0;width:24px;height:24px;margin-left:-12px;border-radius:50%;background:radial-gradient(circle at 40% 35%,#fff,#c4c7cb 45%,#7d8187);box-shadow:0 2px 4px rgba(0,0,0,.7)';
        // 누르기 · 끌기 둘 다: 손잡이를 끄는 동안은 위치만 보여 주고, 놓을 때 옮긴다
        // (막대가 가늘어서 위아래로 넉넉한 투명 판을 깔아 잡기 쉽게)
        const grab = mk('div', '', [P.x - 10, P.y - 12, P.w + 20, 32]);

        grab.style.cssText += 'cursor:pointer;-webkit-app-region:no-drag;z-index:3';

        const ratio = (e) => {

            const r = ui.prog.getBoundingClientRect();

            return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));

        };

        const showAt = (f) => {

            ui.progFill.style.width = (f * 100) + '%';
            ui.progKnob.style.left = (f * 100) + '%';

        };

        grab.addEventListener('pointerdown', (e) => {

            if (!isFinite(engine.el.duration) || engine.el.duration <= 0) {

                return;

            }

            ui.dragging = true;
            grab.setPointerCapture(e.pointerId);
            showAt(ratio(e));

        });

        grab.addEventListener('pointermove', (e) => {

            if (ui.dragging) {

                showAt(ratio(e));

            }

        });

        const drop = (e) => {

            if (!ui.dragging) {

                return;

            }

            ui.dragging = false;
            engine.seek(ratio(e) * engine.el.duration);

            if (engine.el.src.startsWith('proxy://ytpipe')) {

                toast('소리를 받는 중입니다. 몇 초 뒤 다시 옮겨 주세요', 4000);

            }

        };

        grab.addEventListener('pointerup', drop);
        grab.addEventListener('pointercancel', () => {

            ui.dragging = false;

        });

        ui.repeatBtn = hot(L.repeat, '반복', () => {

            state.repeat = !state.repeat;
            update();
            save();

        });
        ui.shuffleBtn = hot(L.shuffle, '셔플', () => {

            state.shuffle = !state.shuffle;
            update();
            save();

        });
        hot(L.list, '재생목록 크게 보기', () => togglePanel('list'));

        // 가사 버튼 (가사 기능이 없는 휴대폰 앱에서는 만들지 않는다)
        if (L.lyrics && api.lyricsGet) {

            ui.lyrBtn = hot(L.lyrics, '가사 보기 (L)', () => togglePanel('lyr'));
            ui.lyrBtn.classList.add('lyrbtn');
            ui.lyrBtn.textContent = '가사';

        }

        ui.repeatLed = mk('div', '', [L.repeat[0] + L.repeat[2] / 2 - 5, L.repeat[1] + L.repeat[3] + 2, 10, 3]);
        ui.shuffleLed = mk('div', '', [L.shuffle[0] + L.shuffle[2] / 2 - 5, L.shuffle[1] + L.shuffle[3] + 2, 10, 3]);

        // 스펙트럼
        const S = skin.spectrum;
        const sw = mk('div', 'eqb-wrap', S.box);

        sw.style.gap = S.gap + 'px';
        ui.bars = [];

        for (let i = 0; i < S.bars; i++) {

            const b = mk('div', S.small ? 'eqs' : 'eqbar', null, sw);

            b.style.width = S.barW + 'px';
            b.style.height = '2px';
            b.style.visibility = 'hidden';
            ui.bars.push(b);

        }

        ui.lcdDim = mk('div', 'dim', L.box);

        // 테이프 릴
        ui.reels = (skin.reels || []).map((r) => img(r.img, [r.x, r.y, r.s, r.s], 'spin'));
        buildDoor();
        buildLp();

        // 겹쳐 보이는 화면은 테이프 릴보다 위에
        if (ui.screen) {

            stage.appendChild(ui.screen);
            stage.appendChild(ui.screenYt);

        }

        // 재생목록
        const PL = skin.playlist;

        if (ui.screen) {

            layer = ui.screenList;

        }

        ui.list = mk('div', 'list', PL.box);
        ui.list.style.setProperty('--row', PL.row + 'px');

        if (PL.count) {

            ui.count = mk('span', '', [PL.count[0], PL.count[1]]);
            ui.count.style.cssText += 'color:#e4e4e4;font-size:18px';

        }

        buildPlButtons(skin.plButtons, null);

        if (PL.scroll) {

            buildScrollBar(PL.scroll);

        }

        // 재생목록 자리를 턴테이블로 덮는 스킨: 곡이 나오는 동안 LP 가 돈다 (누르면 큰 재생목록)
        if (skin.turntable) {

            const T = skin.turntable;
            const L = T.label;

            ui.turntable = mk('div', 'turntable', T.box);
            ui.turntable.style.backgroundImage = 'url(' + skin.dir + T.img + ')';
            ui.turntable.addEventListener('click', () => togglePanel('list'));

            // 비스듬히 본 판이라 라벨은 둥글게 돌리고 겉에서 납작하게 (타원)
            const w = mk('div', 'lpwrap', [L.cx - T.box[0] - L.rx, L.cy - T.box[1] - L.rx, L.rx * 2, L.rx * 2], ui.turntable);

            w.style.transform = 'scaleY(' + (L.ry / L.rx).toFixed(3) + ')';
            ui.ttLabel = img(L.img, [0, 0, L.rx * 2, L.rx * 2], 'spin lplabel', w);
            ui.reels.push(ui.ttLabel);

        }

        ui.listDim = mk('div', 'dim', PL.dim);
        layer = null;

        // 헤드폰 단자: 이어폰이 꽂히면 플러그가 꽂힌 모습 + 불빛
        if (skin.jack) {

            const J = skin.jack;

            ui.jack = mk('div', 'jackplug hidden', [J.x - J.r, J.y - J.r, J.r * 2, J.r * 2]);

            if (J.icon) {

                ui.jackIcon = mk('div', 'jackicon hidden', J.icon);

            }

            checkPhones();

        }

        // VU 미터
        ui.needles = skin.vu.map((v) => {

            const box = mk('div', '', v.box);

            box.style.overflow = 'hidden';

            const n = mk('div', 'needle', [v.pivot[0], v.pivot[1] - v.len, undefined, v.len], box);

            img(v.hub.img, [v.hub.x, v.hub.y, v.hub.w, v.hub.h], '', box);
            v.dim = mk('div', 'dim', [0, 0, v.box[2], v.box[3]], box);
            v.dim.style.background = 'rgba(0,0,0,.45)';

            return { el: n, cfg: v };

        });

        buildBigList();
        buildEqPanel();

        if (api.lyricsGet) {

            buildLyrPanel();

        }

        renderList();
        update();
        resize();

    }


    function buildPlButtons(cfg, parent) {

        const boxes = cfg.boxes || [0, 1, 2, 3, 4].map((i) => [cfg.x + i * cfg.step, cfg.y, cfg.w, cfg.h]);
        // 라디오 중에는 + 가 채널 찾기, 휴지통이 찾은 채널 삭제
        const radio = () => state.mode === 'radio';
        const defs = [
            ['clearall', '재생목록 전체 삭제', clearAll],
            ['plus', '파일 추가', () => (radio() ? scanChannels() : addFiles())],
            ['trash', '선택한 곡 삭제', () => (radio() ? deleteFound() : deleteCurrent())],
            ['folder', '폴더 가져오기', addFolder],
            ['list', '재생목록 크게 보기', () => togglePanel('list')]
        ];

        defs.forEach((d, i) => {

            const b = mk('button', 'pbtn', boxes[i], parent);

            b.type = 'button';
            b.title = d[1];
            b.setAttribute('aria-label', d[1]);
            b.innerHTML = d[0] === 'folder' || d[0] === 'list' ? icon(d[0]).replace(/currentColor/g, '#fff') : icon(d[0]);
            b.addEventListener('click', d[2]);
            b.dataset.kind = d[0];
            ui.plBtns = (ui.plBtns || []).concat([b]);

            if (parent) {

                b.style.position = 'relative';
                b.style.left = '0';
                b.style.top = '0';

            }

        });

    }


    function buildBigList() {

        // 스킨에 큰 재생목록 자리가 따로 있으면 그것을 쓴다 (세로 스킨: 아래 끝까지, 줄 높게)
        const BL = skin.bigList || {};
        const p = mk('div', 'big biglist hidden', BL.box || skin.panel);
        const head = mk('div', 'bighead', null, p);

        head.style.cssText = 'display:flex;align-items:center;gap:10px;height:34px';
        head.innerHTML = '<span style="color:#fff;font-size:19px;font-weight:700">재생목록</span>';
        ui.bigCount = mk('span', '', null, head);
        ui.bigCount.style.cssText = 'color:#d6d6d6;font-size:16px;flex-grow:1';

        const btns = mk('div', '', null, head);

        btns.style.cssText = 'display:flex;gap:6px';
        buildPlButtons({ boxes: [null, null, null, null, null] }, btns);

        const close = mk('button', 'pbtn', null, btns);

        close.type = 'button';
        close.style.position = 'relative';
        close.innerHTML = icon('close');
        close.setAttribute('aria-label', '닫기');
        close.addEventListener('click', () => togglePanel('list'));

        ui.bigList = mk('div', 'list', null, p);
        ui.bigList.style.cssText = 'position:relative;flex-grow:1;--row:' + (BL.row || 36) + 'px';
        ui.bigPanel = p;

    }


    // -----------------------------------------------------------
    // 가사
    // 가사 창이 열려 있을 때만 읽는다. 시간이 든 가사는 노래를 따라가고,
    // 시간이 없는 가사는 그대로 보여 준다 (휠로 넘김)
    // -----------------------------------------------------------

    const lyr = {
        key: '',             // 지금 보여 주는 곡
        seq: 0,              // 늦게 온 결과 무시용
        lines: [],
        synced: false,
        offset: 0,           // + 면 가사가 늦게, - 면 빨리
        source: '',
        own: false,          // 사용자가 고른 가사인지
        found: [],           // 인터넷에서 찾은 후보
        pick: -1,
        busy: false,
        note: '',
        now: -1,
        holdUntil: 0         // 휠로 넘긴 뒤 잠깐은 따라가지 않는다
    };
    const lyrTried = new Set();     // 자동 찾기를 이미 해 본 곡


    function lyrTrack() {

        const t = state.files[state.current];

        if (!t || state.mode === 'radio') {

            return null;

        }

        return { path: t.path || '', link: t.link || '', name: t.name, len: t.len || 0 };

    }


    function lyrKey(t) {

        return t ? (t.path || t.link || t.name) : '';

    }


    async function loadLyrics() {

        const t = lyrTrack();
        const my = ++lyr.seq;

        Object.assign(lyr, { key: lyrKey(t), lines: [], synced: false, offset: 0, source: '', own: false, busy: false, note: '', now: -1, holdUntil: 0 });

        if (!t) {

            lyr.found = [];
            lyr.pick = -1;
            lyr.note = state.mode === 'radio' ? '라디오에서는 가사가 나오지 않습니다' : '재생목록에 곡을 추가하세요';
            renderLyrics();

            return;

        }

        const r = await api.lyricsGet(t);

        if (my !== lyr.seq) {

            return;

        }

        lyr.offset = r.offset || 0;

        if (r.ok) {

            Object.assign(lyr, { lines: r.lines, synced: r.synced, source: r.source, own: r.own });

        } else {

            lyr.note = '이 곡에는 가사가 없습니다.\n[인터넷에서 찾기] 를 누르거나 [파일 열기] 로 가사 파일(.lrc · .txt)을 골라 주세요';

        }

        renderLyrics();

        if (!r.ok && state.lyricsAuto && !state.files[state.current].pending && !t.name.startsWith('(열지 못함)') && !lyrTried.has(lyr.key)) {

            lyrTried.add(lyr.key);
            findLyrics();

        }

    }


    // 인터넷에서 찾기: 처음 누르면 찾고, 다시 누르면 다음 후보로 바꾼다
    async function findLyrics() {

        const t = lyrTrack();

        if (!t || lyr.busy) {

            return;

        }

        const key = lyr.key;

        if (!lyr.found.length) {

            const my = ++lyr.seq;

            lyr.busy = true;
            renderLyrics();

            const r = await api.lyricsSearch(t);

            if (my !== lyr.seq) {

                return;

            }

            lyr.busy = false;

            if (!r.ok || !r.list.length) {

                const why = r.ok ? '인터넷에서도 이 곡의 가사를 찾지 못했습니다' : r.error;

                // 이미 가사가 떠 있으면 그대로 두고 표시창에만 알린다
                if (lyr.lines.length) {

                    toast(why, 4000);

                } else {

                    lyr.note = why;

                }

                renderLyrics();

                return;

            }

            lyr.found = r.list;
            lyr.pick = -1;

        }

        lyr.pick = (lyr.pick + 1) % lyr.found.length;

        const f = lyr.found[lyr.pick];

        // 다른 가사로 바꾸면 맞춰 둔 시간은 처음으로
        await api.lyricsSave(t, { text: f.text, source: '인터넷 · ' + f.title + (f.artist ? ' - ' + f.artist : ''), offset: 0 });

        if (key === lyr.key) {

            loadLyrics();

        }

    }


    async function openLyricsFile() {

        const t = lyrTrack();

        if (!t) {

            return;

        }

        const r = await api.lyricsPick(t);

        if (r.canceled) {

            return;

        }

        if (!r.ok) {

            toast(r.error, 5000);

            return;

        }

        if (lyrKey(t) === lyr.key) {

            loadLyrics();

        }

    }


    async function dropLyrics() {

        const t = lyrTrack();

        if (!t) {

            return;

        }

        const key = lyr.key;

        // 지운 곡을 자동 찾기가 바로 다시 넣지 않게
        lyrTried.add(key);
        await api.lyricsSave(t, { text: '', source: '', offset: 0 });

        if (key === lyr.key) {

            lyr.found = [];
            lyr.pick = -1;
            loadLyrics();

        }

    }


    function shiftLyrics(d) {

        const t = lyrTrack();

        if (!t || !lyr.synced) {

            return;

        }

        lyr.offset = Math.round((lyr.offset + d) * 10) / 10;
        lyr.holdUntil = 0;
        api.lyricsSave(t, { offset: lyr.offset });
        drawLyrHead();

    }


    function buildLyrPanel() {

        // 세로 스킨은 큰 재생목록과 같은 넓은 자리를 쓴다
        const p = mk('div', 'big lyr hidden', (skin.bigList && skin.bigList.box) || skin.panel);
        const head = mk('div', 'lyr-head', null, p);

        ui.lyrTitle = mk('span', 'lyr-title', null, head);

        const btn = (text, title, fn) => {

            const b = mk('button', 'mb eqp', null, head);

            b.type = 'button';
            b.textContent = text;
            b.title = title;
            b.addEventListener('click', fn);

            return b;

        };

        ui.lyrFind = btn('인터넷에서 찾기', '곡 제목 · 가수로 인터넷에서 가사 찾기 (다시 누르면 다른 가사)', findLyrics);
        ui.lyrOpen = btn('파일 열기', '가사 파일(.lrc · .txt) 고르기', openLyricsFile);
        ui.lyrDrop = btn('가사 빼기', '고른 가사를 빼고 처음 상태로', dropLyrics);

        const close = mk('button', 'pbtn', null, head);

        close.type = 'button';
        close.style.position = 'relative';
        close.style.flex = 'none';
        close.innerHTML = icon('close');
        close.setAttribute('aria-label', '가사 닫기');
        close.addEventListener('click', () => togglePanel('lyr'));

        ui.lyrBox = mk('div', 'list lyr-box', null, p);
        ui.lyrBox.addEventListener('wheel', () => {

            lyr.holdUntil = Date.now() + 4000;

        });
        ui.lyrBox.addEventListener('pointerdown', () => {

            lyr.holdUntil = Date.now() + 4000;

        });

        const foot = mk('div', 'lyr-foot', null, p);

        ui.lyrSource = mk('span', 'lyr-source', null, foot);

        const auto = mk('label', 'lyr-auto', null, foot);

        ui.lyrAuto = mk('input', '', null, auto);
        ui.lyrAuto.type = 'checkbox';
        ui.lyrAuto.addEventListener('change', () => {

            state.lyricsAuto = ui.lyrAuto.checked;
            ui.lyrAuto.blur();
            save();

            if (state.lyricsAuto && !lyr.lines.length) {

                findLyrics();

            }

        });
        auto.append('가사 없으면 자동으로 찾기');

        ui.lyrShift = mk('span', 'lyr-shift', null, foot);

        const early = mk('button', 'mb eqp', null, ui.lyrShift);

        early.type = 'button';
        early.textContent = '빨리';
        early.title = '가사를 0.5초 빨리';
        early.addEventListener('click', () => shiftLyrics(-0.5));
        ui.lyrOff = mk('span', 'mono lyr-off', null, ui.lyrShift);

        const late = mk('button', 'mb eqp', null, ui.lyrShift);

        late.type = 'button';
        late.textContent = '늦게';
        late.title = '가사를 0.5초 늦게';
        late.addEventListener('click', () => shiftLyrics(0.5));
        ui.lyrPanel = p;
        renderLyrics();

    }


    function drawLyrHead() {

        const t = lyrTrack();

        ui.lyrTitle.textContent = '가사' + (t ? ' · ' + t.name.replace(/\.(mp3|wav|flac|ogg|m4a)$/i, '') : '');
        ui.lyrTitle.title = t ? t.name : '';
        ui.lyrFind.textContent = lyr.busy ? '찾는 중...' : (lyr.found.length > 1 ? '다른 가사 ' + (lyr.pick + 1) + '/' + lyr.found.length : '인터넷에서 찾기');
        ui.lyrFind.disabled = lyr.busy || !t;
        ui.lyrOpen.disabled = !t;
        ui.lyrDrop.classList.toggle('hidden', !lyr.own);
        ui.lyrSource.textContent = lyr.source ? lyr.source + (lyr.synced ? '' : ' (시간 정보 없음)') : '';
        ui.lyrAuto.checked = !!state.lyricsAuto;
        ui.lyrShift.classList.toggle('hidden', !lyr.synced);
        ui.lyrOff.textContent = (lyr.offset > 0 ? '+' : '') + lyr.offset.toFixed(1) + '초';

    }


    function renderLyrics() {

        if (!ui.lyrPanel) {

            return;

        }

        drawLyrHead();
        ui.lyrBox.innerHTML = '';
        ui.lyrBox.scrollTop = 0;
        ui.lyrRows = [];
        ui.lyrMoved = false;
        lyr.now = -1;

        if (!lyr.lines.length) {

            mk('div', 'lyr-note', null, ui.lyrBox).textContent = lyr.busy ? '인터넷에서 가사를 찾는 중입니다...' : lyr.note;

            return;

        }

        ui.lyrBox.classList.toggle('synced', lyr.synced);

        for (const x of lyr.lines) {

            const row = mk('div', 'lyr-line', null, ui.lyrBox);

            row.textContent = x.text || (lyr.synced ? '♪' : '\u00A0');

            // 줄을 누르면 그 자리부터 듣기
            if (lyr.synced) {

                row.addEventListener('click', () => {

                    if (!isFinite(engine.el.duration)) {

                        return;

                    }

                    engine.seek(Math.max(0, x.t + lyr.offset));
                    lyr.holdUntil = 0;

                });

            }

            ui.lyrRows.push(row);

        }

    }


    // 매 프레임: 지금 부르는 줄에 불을 켜고 가운데로
    function followLyrics(pos) {

        if (!state.lyrOpen || !lyr.synced || !ui.lyrRows.length) {

            return;

        }

        const at = pos - lyr.offset + 0.05;
        let lo = 0;
        let hi = lyr.lines.length;

        while (lo < hi) {

            const mid = (lo + hi) >> 1;

            if (lyr.lines[mid].t <= at) {

                lo = mid + 1;

            } else {

                hi = mid;

            }

        }

        const now = lo - 1;

        if (now !== lyr.now) {

            if (ui.lyrRows[lyr.now]) {

                ui.lyrRows[lyr.now].classList.remove('on');

            }

            if (ui.lyrRows[now]) {

                ui.lyrRows[now].classList.add('on');

            }

            lyr.now = now;
            ui.lyrMoved = false;

        }

        if (!ui.lyrMoved && Date.now() >= lyr.holdUntil) {

            const row = ui.lyrRows[Math.max(0, now)];

            ui.lyrMoved = true;
            ui.lyrBox.scrollTo({ top: row.offsetTop - (ui.lyrBox.clientHeight - row.offsetHeight) / 2, behavior: 'smooth' });

        }

    }


    if (api.onLyricsToggle) {

        api.onLyricsToggle(() => togglePanel('lyr'));

    }


    function buildEqPanel() {

        const p = mk('div', 'big hidden', skin.panel);

        p.style.gap = '12px';

        const head = mk('div', '', null, p);

        head.style.cssText = 'display:flex;align-items:center;gap:12px;height:34px';
        head.innerHTML = '<span style="color:#ffb547;font:600 20px \'Bahnschrift SemiCondensed\',sans-serif;letter-spacing:2px;text-shadow:0 0 8px rgba(255,160,40,.7)">GRAPHIC EQUALIZER</span>';
        ui.eqName = mk('span', '', null, head);
        ui.eqName.style.cssText = 'color:#d6d6d6;font-size:15px;flex-grow:1';
        ui.eqOnBtn = mk('button', 'mb eqp', null, head);
        ui.eqOnBtn.type = 'button';
        ui.eqOnBtn.addEventListener('click', () => {

            state.eqOn = !state.eqOn;
            engine.setEq(state.gains, state.eqOn);
            update();
            save();

        });

        const close = mk('button', 'pbtn', null, head);

        close.type = 'button';
        close.style.position = 'relative';
        close.innerHTML = icon('close');
        close.setAttribute('aria-label', '이퀄라이저 닫기');
        close.addEventListener('click', () => togglePanel('eq'));

        const body = mk('div', '', null, p);

        body.style.cssText = 'flex-grow:1;display:flex;gap:10px;align-items:stretch;padding:10px 14px;border-radius:8px;background:linear-gradient(180deg,#0c0b0a,#181512);box-shadow:inset 0 2px 8px rgba(0,0,0,.9)';
        body.innerHTML = '<div style="display:flex;flex-direction:column;justify-content:space-between;padding:22px 0 26px;color:#9d8a6a;font:12px Consolas,monospace"><span>+12</span><span>0</span><span>-12</span></div>';
        ui.sliders = [];
        ui.dbs = [];

        BAND_LABELS.forEach((lb, i) => {

            const col = mk('label', '', null, body);

            col.style.cssText = 'flex:1 1 0;display:flex;flex-direction:column;align-items:center;gap:6px';

            const db = mk('span', 'mono', null, col);

            db.style.cssText = 'color:#ffb547;font-size:14px;height:16px';

            const s = mk('input', 'vsl', null, col);

            s.type = 'range';
            s.min = '-12';
            s.max = '12';
            s.step = '1';
            s.setAttribute('aria-label', lb + 'Hz 대역');
            s.addEventListener('input', () => {

                state.gains[i] = parseInt(s.value, 10);
                state.preset = '사용자';
                engine.setEq(state.gains, state.eqOn);
                update();
                save();

            });

            const name = mk('span', 'mono', null, col);

            name.style.cssText = 'color:#e6e6e6;font-size:13px';
            name.textContent = lb;
            ui.sliders.push(s);
            ui.dbs.push(db);

        });

        const pre = mk('div', '', null, p);

        pre.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap';
        ui.presetBtns = Object.keys(PRESETS).map((name) => {

            const b = mk('button', 'mb eqp', null, pre);

            b.type = 'button';
            b.textContent = name;
            b.addEventListener('click', () => {

                state.preset = name;
                state.gains = PRESETS[name].slice();
                engine.setEq(state.gains, state.eqOn);
                update();
                save();

            });

            return { name: name, el: b };

        });

        ui.eqPanel = p;

    }


    function renderRows(host, rowPx, font) {

        host.innerHTML = '';

        // 라디오: 재생목록 자리에 찾은 채널 목록
        if (state.mode === 'radio') {

            const sel = currentFound();

            if (state.found.length === 0) {

                const hint = document.createElement('div');

                hint.className = 'row';
                hint.style.cssText = 'height:auto;padding:10px 12px;line-height:1.5;color:#d9c9a8;white-space:normal';
                hint.style.fontSize = Math.max(13, font - 2) + 'px';
                hint.textContent = '찾은 채널이 없습니다. 돋보기 버튼(채널 찾기)을 누르면 방송을 찾아 여기에 넣습니다.';
                host.appendChild(hint);

                return;

            }

            state.found.forEach((x, i) => {

                const b = document.createElement('button');
                const on = i === sel;

                b.type = 'button';
                b.className = 'row' + (on ? ' sel' : (i % 2 === 1 ? ' alt' : ''));
                b.style.height = rowPx + 'px';
                b.style.fontSize = font + 'px';
                b.innerHTML = '<span style="width:22px;display:flex;justify-content:center">' + (on ? icon('play') : icon('radio').replace(/currentColor/g, '#e6e6e6')) + '</span>'
                    + '<span class="mono" style="width:' + Math.round(font * 5) + 'px">' + x.band + ' ' + (x.band === 'FM' ? x.freq.toFixed(1) : x.freq) + '</span>'
                    + '<span class="nm"></span>'
                    + '<span class="tag">' + x.band + '</span>';
                b.children[2].textContent = x.name;
                b.addEventListener('click', () => tuneTo(x.band, x.freq));
                host.appendChild(b);

            });

            return;

        }

        state.files.forEach((t, i) => {

            const b = document.createElement('button');
            const cur = i === state.current;

            b.type = 'button';
            b.className = 'row' + (cur ? ' sel' : (i % 2 === 1 ? ' alt' : '')) + (picks.has(t) ? ' pick' : '');
            // 긴 제목은 두 줄까지 보이도록 줄 높이를 늘릴 수 있게 (짧으면 원래 높이)
            b.style.minHeight = rowPx + 'px';
            b.style.fontSize = font + 'px';

            let ico = icon('note').replace(/currentColor/g, '#e6e6e6');

            if (cur) {

                ico = icon('play');

            } else if (t.type === 'YT' && isYoutube(t.link)) {

                ico = icon('yt');

            }

            b.innerHTML = '<span style="width:22px;display:flex;justify-content:center">' + ico + '</span>'
                + '<span class="mono" style="width:' + Math.round(font * 1.5) + 'px">' + ('0' + (i + 1)).slice(-2) + '</span>'
                + '<span class="nm"></span>'
                + '<span class="mono">' + (t.len ? fmt(t.len) : '--:--') + '</span>'
                + '<span class="tag">' + (t.type === 'YT' ? linkTag(t.link) : fileTag(t.name)) + '</span>';
            b.children[2].textContent = t.name;
            b.draggable = true;

            // 줄을 끌어서 순서 바꾸기
            b.addEventListener('dragstart', (e) => {

                rowDrag = { from: i };
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', '');
                b.classList.add('dragging');

            });

            b.addEventListener('dragend', () => {

                rowDrag = null;
                b.classList.remove('dragging');
                host.querySelectorAll('.drop-above,.drop-below').forEach((x) => x.classList.remove('drop-above', 'drop-below'));

            });

            b.addEventListener('dragover', (e) => {

                if (!rowDrag) {

                    return;

                }

                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';

                const r = b.getBoundingClientRect();
                const below = e.clientY > r.top + r.height / 2;

                host.querySelectorAll('.drop-above,.drop-below').forEach((x) => x.classList.remove('drop-above', 'drop-below'));
                b.classList.add(below ? 'drop-below' : 'drop-above');

            });

            b.addEventListener('drop', (e) => {

                if (!rowDrag) {

                    return;

                }

                e.preventDefault();

                const r = b.getBoundingClientRect();
                const below = e.clientY > r.top + r.height / 2;

                moveTrack(rowDrag.from, i + (below ? 1 : 0));
                rowDrag = null;

            });

            b.addEventListener('dblclick', () => playIndex(i));
            b.addEventListener('click', (e) => {

                // 한 번 누르기는 고르기만 (재생 중인 곡은 그대로) · 두 번 누르면 재생
                pickRow(i, e);

            });
            host.appendChild(b);

        });

    }


    let rowDrag = null;         // 목록 안에서 끌고 있는 줄


    // 곡 순서 바꾸기 (to = 넣을 자리, 옮기기 전 번호 기준)
    function moveTrack(from, to) {

        if (to > from) {

            to--;

        }

        if (from === to || from < 0 || from >= state.files.length) {

            renderList();

            return;

        }

        const cur = state.files[state.current];
        const [t] = state.files.splice(from, 1);

        state.files.splice(to, 0, t);
        state.current = Math.max(0, state.files.indexOf(cur));
        picks.clear();
        picks.add(t);
        pickAnchor = to;
        renderList();
        save();

    }


    function renderList() {

        if (!skin) {

            return;

        }

        renderRows(ui.list, skin.playlist.row, skin.playlist.font);
        renderRows(ui.bigList, (skin.bigList && skin.bigList.row) || 36, (skin.bigList && skin.bigList.font) || 17);

        const c = state.mode === 'radio' ? '(채널 ' + state.found.length + ')' : '(' + state.files.length + '곡)';

        if (ui.count) {

            ui.count.textContent = c;

        }

        ui.bigCount.textContent = c;

    }


    function setVolume(v) {

        state.volume = Math.max(0, Math.min(100, v));
        applyVolume();
        update();
        save();

    }


    // 휴대폰: 볼륨 노브가 폰 미디어 볼륨을 바꾸고, 앱 소리는 늘 최대로
    function applyVolume() {

        if (api.sysVolSet) {

            engine.setVolume(1);
            api.sysVolSet(state.volume / 100);

        } else {

            engine.setVolume(state.volume / 100);

        }

    }


    // 폰 볼륨 버튼으로 바뀌면 노브를 따라 돌린다 (한 칸 넘게 차이 날 때만: 노브 돌리는 중 흔들림 방지)
    function syncSysVol(r) {

        if (!r) {

            return;

        }

        const v = Math.round(r.v * 100);

        if (Math.abs(v - state.volume) > r.step * 100) {

            state.volume = v;
            engine.setVolume(1);
            update();
            save();

        }

    }


    if (api.onSysVol) {

        api.onSysVol(syncSysVol);

    }


    // -----------------------------------------------------------
    // 화면 갱신
    // -----------------------------------------------------------

    function update() {

        if (!skin) {

            return;

        }

        const on = state.power;
        const radio = state.mode === 'radio';

        // 라디오 ↔ 음악 이 바뀌거나 다른 채널에 맞추면 목록을 다시 그린다
        const listKey = radio + ':' + (radio ? currentFound() : '');

        if (ui.listKey !== listKey) {

            ui.listKey = listKey;
            renderList();

        }

        for (const b of ui.plBtns || []) {

            let t = b.title;

            if (b.dataset.kind === 'plus') {

                t = radio ? (state.scanning ? '채널 찾기 멈춤' : '채널 찾기') : '파일 추가';

            } else if (b.dataset.kind === 'trash') {

                t = radio ? '선택한 채널 삭제' : '선택한 곡 삭제';

            } else if (b.dataset.kind === 'clearall') {

                t = radio ? '찾은 채널 전체 삭제' : '재생목록 전체 삭제';

            }

            if (b.title !== t) {

                b.title = t;
                b.setAttribute('aria-label', t);
                b.innerHTML = icon(b.dataset.kind === 'plus' && radio ? 'search' : b.dataset.kind);

            }

        }

        for (const k of Object.keys(ui.keys)) {

            // 정지 · 꺼내기는 누르는 순간만 들어가고, 나머지는 실제 데크처럼 눌린 채로 있다
            const latch = k !== 'stop' && k !== 'eject' && k !== 'prev' && k !== 'next';

            ui.keys[k].classList.toggle('down', on && ((latch && !radio && state.deck === k) || (k === 'rec' && recorder !== null)));

        }

        for (const m of Object.keys(ui.modes)) {

            let sel = state.mode === m;

            if (m === 'extract') {

                sel = state.extracting >= 0;

            } else if (m === 'list') {

                sel = state.bigList;

            } else if (m === 'folder') {

                sel = false;

            }

            ui.modes[m].classList.toggle('on', on && sel);

        }

        for (const b of Object.keys(ui.bands)) {

            ui.bands[b].classList.toggle('on', on && state.mode === 'radio' && state.band === b);

        }

        for (const b of Object.keys(ui.bands2)) {

            ui.bands2[b].classList.toggle('on', on && state.mode === 'radio' && state.band === b);

        }

        if (ui.freq) {

            const fm = state.band === 'FM';

            ui.freq.children[0].textContent = on ? state.band : '';
            ui.freq.children[1].textContent = on ? (fm ? state.fm.toFixed(1) : String(state.am)) : '';
            ui.freq.children[2].textContent = on ? (fm ? 'MHz' : 'kHz') : '';

        }

        // 겹쳐 보이는 화면: 목록은 S.modes(라디오) 때, 유튜브 링크 칸은 유튜브 때. 라디오는 목록을 위로 올려 넓게
        if (ui.screen) {

            const S = skin.screen;
            const show = S.modes.indexOf(state.mode) >= 0;

            ui.screen.classList.toggle('hidden', !show);
            ui.screenYt.classList.toggle('hidden', state.mode !== 'yt' || !S.ytBg);
            ui.screenList.style.transform = radio ? 'translateY(' + (-S.radioUp) + 'px)' : '';
            ui.list.style.height = (skin.playlist.box[3] + (radio ? S.radioUp : 0)) + 'px';

        }

        if (ui.powerLed) {

            ui.powerLed.classList.toggle('hidden', !on);

        }

        if (ui.ledOff) {

            ui.ledOff.classList.toggle('hidden', on);

        }

        if (ui.pointer) {

            const x = state.band === 'FM' ? skin.dial.fm0 + (state.fm - 88) * skin.dial.fmStep : amToX(state.am);

            ui.pointer.style.left = Math.round(x - skin.dial.box[0]) + 'px';
            ui.dialDim.classList.toggle('hidden', on);

        }

        if (ui.tKnob) {

            // 한 칸에 12도. 표시가 그림에 있는 노브(스킨 2)는 원래 3시를 보고 있어서 12시로 돌려 놓는다
            const steps = state.band === 'FM' ? Math.round((state.fm - 88) * 10) : Math.round((state.am - 531) / 9);

            // zero: 그림이 처음부터 바로 서 있는 노브는 보정하지 않는다 (안드로이드 세로 스킨)
            const zero = skin.tuningKnob.zero !== undefined ? skin.tuningKnob.zero : (skin.tuningKnob.mark ? 0 : 90);

            rotate(ui.tKnob, steps * 12 - zero);

        }

        if (ui.vKnob) {

            // 0 = MIN(7시 반), 100 = MAX(4시 반). 스킨 2 노브 그림은 표시가 원래 오른쪽(3시)을 보고 있다
            rotate(ui.vKnob, state.volume / 100 * 270 - (skin.volumeKnob.mark || skin.volumeKnob.shade ? 135 : 225));

        }

        // 글자
        const t = state.files[state.current];
        let title = '';

        if (!on) {

            title = '';

        } else if (recorder && !state.msg) {

            title = '● 녹음 중 ' + fmt((Date.now() - recorder.startedAt) / 1000);

        } else if (state.extracting >= 0) {

            title = state.extracting > 100 ? 'MP3 로 변환 중...' : '음원 추출 중... ' + state.extracting + '%';

        } else if (state.msg) {

            title = state.msg;

        } else if (radio) {

            const st = currentStation();

            title = st ? st.name : '잡음 ~ 방송을 찾는 중';

        } else if (t) {

            title = t.name;

        } else {

            title = '재생목록에 MP3를 추가하세요';

        }

        setScroll(ui.title, title, on && !engine.el.paused);
        syncNowPlaying(on, radio, t);

        if (ui.artist) {

            ui.artist.textContent = on ? 'Artist : ' + (radio ? '라디오' : (t && t.type === 'YT' ? 'YouTube' : '내 음악')) : '';
            ui.album.textContent = on ? 'Album : ' + (radio ? (state.band + ' ' + (state.band === 'FM' ? state.fm.toFixed(1) : state.am)) : (t && t.path ? t.path.split(/[\\/]/).slice(-2, -1)[0] || '' : '')) : '';

        }

        ui.repeatLed.className = on && state.repeat ? 'lit sel-led' : '';
        ui.shuffleLed.className = on && state.shuffle ? 'lit sel-led' : '';

        // 켜져 있으면 버튼 자체에 연두색 불 (한눈에 보이게)
        ui.repeatBtn.classList.toggle('sel', on && state.repeat);
        ui.shuffleBtn.classList.toggle('sel', on && state.shuffle);
        ui.lcdDim.classList.toggle('hidden', on);
        ui.listDim.classList.toggle('hidden', on);
        ui.prog.classList.toggle('hidden', radio);

        if (ui.xbar) {

            const x = state.extracting;

            ui.xbar.classList.toggle('hidden', x < 0);
            ui.xfill.style.width = Math.min(100, Math.max(0, x)) + '%';
            ui.xtext.textContent = x > 100 ? 'MP3 로 변환 중...' : (x === 0 ? '음원 추출 준비 중...' : '음원 추출 중 ' + x + '%');

        }

        for (const n of ui.needles) {

            n.cfg.dim.classList.toggle('hidden', on);

        }

        ui.bigPanel.classList.toggle('hidden', !state.bigList);
        ui.eqPanel.classList.toggle('hidden', !state.eqOpen);

        if (ui.lyrPanel) {

            ui.lyrPanel.classList.toggle('hidden', !state.lyrOpen);

            if (ui.lyrBtn) {

                ui.lyrBtn.classList.toggle('on', on && state.lyrOpen);

            }

            // 곡이 바뀌었으면 가사도 새로 (라디오는 빈 이름)
            // 유튜브 곡은 제목이 채워지면 한 번 더 (제목을 알아야 찾을 수 있다)
            const lt = lyrTrack();
            const wait = !!(lt && t && t.pending);
            const lk = (lyrKey(lt) || state.mode) + (wait ? ' (제목 기다림)' : '');

            if (state.lyrOpen && ui.lyrShown !== lk) {

                ui.lyrShown = lk;

                if (lyr.key !== lyrKey(lt)) {

                    lyr.found = [];
                    lyr.pick = -1;

                }

                loadLyrics();

            }

        }

        ui.eqName.textContent = '10밴드 · ' + state.preset;
        ui.eqOnBtn.textContent = state.eqOn ? 'EQ 켜짐' : 'EQ 꺼짐';
        ui.eqOnBtn.classList.toggle('on', state.eqOn);

        ui.sliders.forEach((s, i) => {

            s.value = String(state.gains[i]);
            ui.dbs[i].textContent = (state.gains[i] > 0 ? '+' : '') + state.gains[i];

        });

        for (const p of ui.presetBtns) {

            p.el.classList.toggle('on', state.preset === p.name);

        }

    }


    // 매 프레임: 바늘, 스펙트럼, 진행바, 시간, 릴
    let coneKick = 0;


    // 녹음 시간이 표시창에서 1초마다 바뀌게
    let recSec = -1;

    function frame() {

        if (recorder && !state.msg) {

            const sec = Math.floor((Date.now() - recorder.startedAt) / 1000);

            if (sec !== recSec) {

                recSec = sec;
                update();

            }

        }

        if (skin) {

            const on = state.power;
            const el = engine.el;

            // 빨리감기/되감기
            if (on && (state.deck === 'ff' || state.deck === 'rew') && isFinite(el.duration)) {

                el.currentTime = Math.max(0, Math.min(el.duration - 0.2, el.currentTime + (state.deck === 'ff' ? 0.25 : -0.25)));

            }

            const lv = on ? engine.levels() : [0, 0];

            ui.needles.forEach((n, i) => {

                const c = n.cfg;

                n.el.style.transform = 'rotate(' + (c.min + lv[i] * (c.max - c.min)).toFixed(1) + 'deg)';

            });

            const sp = on ? engine.spectrum(ui.bars.length) : [];
            const maxH = skin.spectrum.box[3];

            ui.bars.forEach((b, i) => {

                const h = Math.round((sp[i] || 0) * maxH);

                // 소리가 없으면 막대를 아예 감춘다
                if (h < 2) {

                    b.style.visibility = 'hidden';

                } else {

                    b.style.visibility = 'visible';
                    b.style.height = h + 'px';

                }

            });

            const dur = isFinite(el.duration) ? el.duration : (state.files[state.current] || {}).len || 0;
            const pos = el.currentTime || 0;
            const pct = dur > 0 ? Math.min(100, pos / dur * 100) : 0;

            if (!ui.dragging) {

                ui.progFill.style.width = pct + '%';
                ui.progKnob.style.left = pct + '%';

            }

            if (state.mode === 'radio') {

                if (ui.time) {

                    ui.time.textContent = on ? (state.band === 'FM' ? 'FM ' + state.fm.toFixed(1) : 'AM ' + state.am) : '';

                }

            } else if (ui.time) {

                ui.time.textContent = on ? fmt(pos) + ' / ' + fmt(dur) : '';

            }

            if (!ui.bigTime && ui.elapsed) {

                if (state.mode === 'radio') {

                    // 라디오: 시간 대신 오른쪽에 주파수
                    ui.elapsed.textContent = '';
                    ui.total.textContent = on ? (state.band === 'FM' ? 'FM ' + state.fm.toFixed(1) : 'AM ' + state.am) : '';

                } else {

                    ui.elapsed.textContent = on ? fmt(pos) : '';
                    ui.total.textContent = on ? fmt(dur) : '';

                }

            }

            if (ui.tuneZone) {

                ui.tuneZone.classList.toggle('on', on && state.mode === 'radio');

            }

            if (ui.bigTime && state.mode === 'radio') {

                ui.bigTime.textContent = on ? (state.band === 'FM' ? 'FM ' + state.fm.toFixed(1) : 'AM ' + state.am) : '';
                ui.elapsed.textContent = '';
                ui.total.textContent = '';

            } else if (ui.bigTime) {

                ui.bigTime.textContent = on ? '00:' + fmt(pos) : '';
                ui.elapsed.textContent = on ? fmt(pos) : '';
                ui.total.textContent = on ? fmt(dur) : '';

            }

            followLyrics(pos);

            const running = on && state.mode !== 'radio' && !el.paused;
            const fast = state.deck === 'ff' || state.deck === 'rew';

            for (const r of ui.reels) {

                r.className = 'spin' + (running || (on && fast) ? ' on' : '') + (fast ? ' fast' : '');

            }

            // 턴테이블은 라디오일 때 숨긴다 (그 자리에 찾은 채널 목록)
            if (ui.turntable) {

                ui.turntable.classList.toggle('hidden', state.mode === 'radio');

            }

            const playing = on && (running || state.mode === 'radio');

            // 스피커 콘: 저음 세기에 따라 매 순간 앞뒤로 떨린다
            const bass = playing ? Math.max(sp[0] || 0, sp[1] || 0, (lv[0] + lv[1]) / 2) : 0;

            coneKick = Math.max(bass, coneKick * 0.82);

            // 세기(저음) × 빠른 떨림(초당 약 8번)
            const amp = Math.max(0, coneKick - 0.15) * 0.04;
            const wob = 0.55 + 0.45 * Math.sin(performance.now() * 0.05);

            for (const c of ui.cones) {

                c.style.transform = 'scale(' + (1 + amp * wob).toFixed(4) + ')';

            }

        }

        requestAnimationFrame(frame);

    }


    // 창 크기에 맞춰 스킨 전체를 비율 그대로 키우고 줄인다
    // 안드로이드 세로 화면이면 세로 전용 스킨, 아니면 고른 스킨
    function skinName() {

        if (api.portraitSkin && window.innerHeight > window.innerWidth) {

            if (state.pskin && window.SKINS[state.pskin] && window.SKINS[state.pskin].portrait) {

                return state.pskin;

            }

            if (window.SKINS[api.portraitSkin]) {

                return api.portraitSkin;

            }

        }

        return state.skin;

    }


    function resize() {

        if (!skin) {

            return;

        }

        // 휴대폰을 돌려 세로 ↔ 가로가 바뀌면 화면을 새로 만든다
        if (skin !== window.SKINS[skinName()]) {

            build();

            return;

        }

        const W = window.innerWidth;
        const H = window.innerHeight;
        const full = Math.abs(W / H - skin.width / skin.height) > 0.01;

        if (full && skin.fill && api.keepRatio) {

            // 안드로이드 가로 화면: 몸체 비율을 지키고 남는 양옆(위아래)은 검게
            const f = skin.fill;
            const k = Math.min(W / f[2], H / f[3]);
            const ox = (W - f[2] * k) / 2 - f[0] * k;
            const oy = (H - f[3] * k) / 2 - f[1] * k;

            document.body.classList.add('full');
            stage.style.setProperty('--cx', 1);
            stage.style.setProperty('--cy', 1);
            stage.style.transform = 'translate(' + ox + 'px,' + oy + 'px) scale(' + k + ')';

        } else if (full && skin.fill) {

            // 최대화: 몸체만 화면 가로 · 세로에 꽉 채우고, 바탕화면은 검게 가린다
            const f = skin.fill;
            const sx = W / f[2];
            const sy = H / f[3];

            document.body.classList.add('full');

            // 돌아가는 부품(릴, 노브)은 늘어난 비율을 되돌려 원으로 보이게
            stage.style.setProperty('--cx', (Math.min(sx, sy) / sx).toFixed(4));
            stage.style.setProperty('--cy', (Math.min(sx, sy) / sy).toFixed(4));
            stage.style.transform = 'translate(' + (-f[0] * sx) + 'px,' + (-f[1] * sy) + 'px) scale(' + sx + ',' + sy + ')';

        } else {

            const sx = W / skin.width;
            const sy = H / skin.height;

            document.body.classList.remove('full');
            stage.style.setProperty('--cx', 1);
            stage.style.setProperty('--cy', 1);
            stage.style.transform = 'scale(' + sx + ',' + sy + ')';

        }

    }


    async function changeSkin(name) {

        if (!window.SKINS[name] || name === state.skin) {

            return;

        }

        // 세로 스킨은 따로 기억한다 (가로 스킨 1 · 2 는 그대로)
        if (window.SKINS[name].portrait) {

            state.pskin = name;
            state.bigList = false;
            state.eqOpen = false;
            state.lyrOpen = false;
            build();
            save();

            return;

        }

        state.skin = name;
        state.bigList = false;
        state.eqOpen = false;
        state.lyrOpen = false;
        await api.setSkin(name);
        build();
        save();

    }


    // -----------------------------------------------------------
    // 시작
    // -----------------------------------------------------------

    async function start() {

        const s = await api.loadSettings();

        if (s) {

            for (const k of ['skin', 'pskin', 'band', 'fm', 'am', 'repeat', 'shuffle', 'volume', 'eqOn', 'preset', 'lyricsAuto', 'current']) {

                if (s[k] !== undefined) {

                    state[k] = s[k];

                }

            }

            // 세로 스킨 순서를 바꾼 뒤(카세트 데크가 기본) 처음 켤 때는 예전 선택을 버리고 기본 스킨으로
            if (s.pskinV !== 2) {

                state.pskin = api.portraitSkin;

            }

            if (Array.isArray(s.gains) && s.gains.length === 10) {

                state.gains = s.gains;

            }

            if (Array.isArray(s.found)) {

                state.found = s.found;

            }

            if (Array.isArray(s.files)) {

                // 예전 버전(0.1)에서 저장한 목록은 file:// 주소라 소리 분석(VU · 스펙트럼)용 주소로 바꿔 준다
                state.files = s.files.map((f) => fixTrack(f));

            }

        }

        if (!window.SKINS[state.skin]) {

            state.skin = 'skin1';

        }

        state.current = Math.min(state.current, Math.max(0, state.files.length - 1));

        // 채널 목록이 비어 있으면 들어 있는 방송국을 모두 넣어 둔다 (처음 켤 때)
        if (state.found.length === 0) {

            state.found = allStations().map((x) => ({ band: x.band, freq: x.st.freq, name: x.st.name, src: x.st.src }));

        }

        // 휴대폰: 처음 볼륨은 지금 폰 볼륨으로
        if (api.sysVolGet) {

            const r = await api.sysVolGet();

            if (r) {

                state.volume = Math.round(r.v * 100);

            }

            engine.setVolume(1);

        } else {

            engine.setVolume(state.volume / 100);

        }
        engine.setEq(state.gains, state.eqOn);
        build();
        requestAnimationFrame(frame);

    }


    window.addEventListener('resize', resize);

    window.addEventListener('contextmenu', (e) => {

        e.preventDefault();

        // 글자 칸에서는 잘라내기 · 복사 · 붙여넣기
        if (e.target.tagName === 'INPUT') {

            e.target.focus();
            api.editMenu();

            return;

        }

        api.showMenu();

    });

    window.addEventListener('mouseup', () => api.dragEnd());

    window.addEventListener('wheel', (e) => {

        if (e.ctrlKey) {

            api.zoom(e.deltaY < 0 ? 0.05 : -0.05);

        }

    });

    window.addEventListener('keydown', (e) => {

        // 파일 고르기 창이 떠 있으면 재생 단축키를 쓰지 않는다
        if (document.querySelector('.pk-back:not(.hidden)')) {

            return;

        }

        if (e.key === 'F1') {

            e.preventDefault();
            toggleHelp();

            return;

        }

        if (e.key === 'Delete' && e.target !== ui.url && state.mode !== 'radio') {

            e.preventDefault();
            deleteCurrent();

            return;

        }

        if (e.ctrlKey && (e.key === 'a' || e.key === 'A') && e.target !== ui.url && state.mode !== 'radio') {

            e.preventDefault();
            pickAll();

            return;

        }

        if (e.ctrlKey && (e.key === 's' || e.key === 'S')) {

            e.preventDefault();
            savePlaylist();

            return;

        }

        if (e.ctrlKey && (e.key === 'o' || e.key === 'O')) {

            e.preventDefault();
            loadPlaylist();

            return;

        }

        if (e.key === 'Escape' && ui.help) {

            toggleHelp(false);

            return;

        }

        if (e.key === 'Escape' && state.lyrOpen) {

            togglePanel('lyr');

            return;

        }

        if (e.target === ui.url) {

            return;

        }

        // 가사 (한글 자판이어도 같은 자리 키로)
        if (e.code === 'KeyL' && ui.lyrPanel && !e.ctrlKey && !e.altKey && !e.metaKey && e.target.tagName !== 'INPUT') {

            togglePanel('lyr');

            return;

        }

        if (e.code === 'Space') {

            e.preventDefault();
            press(state.deck === 'play' ? 'pause' : 'play');

        } else if (e.key === 'ArrowRight') {

            engine.seek(engine.el.currentTime + 5);

        } else if (e.key === 'ArrowLeft') {

            engine.seek(engine.el.currentTime - 5);

        } else if (e.key === 'ArrowUp') {

            setVolume(state.volume + 5);

        } else if (e.key === 'ArrowDown') {

            setVolume(state.volume - 5);

        }

    });

    if (api.onSkinChange) {

        api.onSkinChange(changeSkin);

    }

    start();

})();


// 곡명이 칸보다 길면 재생 중에 옆으로 흘러가게 한다
function setScroll(el, text, run) {

    if (el._text !== text) {

        el._text = text;
        el._on = false;
        el.textContent = '';
        el.style.textOverflow = '';

        const s = document.createElement('span');

        s.className = 'mq';
        s.textContent = text;
        el.appendChild(s);

        // 글자 너비를 재 둔다 (흐를 필요가 있는지, 얼마나 빨리 흐를지)
        el._w = s.offsetWidth;
        el._long = el._w > el.clientWidth + 2;

    }

    const s = el.firstChild;
    const want = run && el._long;

    if (!s || want === el._on) {

        return;

    }

    el._on = want;

    if (want) {

        const gap = '\u2003\u2003\u2003';

        // 같은 글을 두 번 이어 붙이고 절반만큼 밀면 끊김 없이 돈다
        s.textContent = el._text + gap + el._text + gap;
        s.style.animationDuration = Math.max(6, (el._w + 60) / 45) + 's';
        s.classList.add('on');
        el.style.textOverflow = 'clip';

    } else {

        s.textContent = el._text;
        s.classList.remove('on');
        el.style.textOverflow = '';

    }

}

