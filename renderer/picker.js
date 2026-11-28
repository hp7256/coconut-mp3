// cocoNut MP3 - 파일 고르기 창 (스킨 색으로 된 프로그램 안 창)
// 메인이 'picker:open' 으로 부르면 창을 띄우고, 고른 결과를 'picker:done' 으로 돌려준다.

(function () {

    'use strict';

    const api = window.api;

    if (!api || !api.onPickerOpen) {

        return;

    }

    const ICON = {
        folder: '<svg width="18" height="16" viewBox="0 0 18 16"><path d="M1 3a1 1 0 0 1 1-1h5l2 2h7a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H2a1 1 0 0 1-1-1z" fill="#e9a23b"/></svg>',
        file: '<svg width="16" height="16" viewBox="0 0 24 26"><path d="M9 20V4l12-3v16" fill="none" stroke="#d8d8d8" stroke-width="2.2"/><ellipse cx="6" cy="20" rx="4" ry="3.2" fill="#d8d8d8"/><ellipse cx="18" cy="17" rx="4" ry="3.2" fill="#d8d8d8"/></svg>',
        list: '<svg width="16" height="16" viewBox="0 0 16 16"><path d="M2 3h12M2 8h12M2 13h8" stroke="#d8d8d8" stroke-width="2" stroke-linecap="round"/></svg>',
        image: '<svg width="16" height="16" viewBox="0 0 16 16"><rect x="1" y="2" width="14" height="12" rx="2" fill="none" stroke="#d8d8d8" stroke-width="1.6"/><path d="M3 12l4-4 3 3 2-2 2 3z" fill="#d8d8d8"/></svg>',
        drive: '<svg width="18" height="16" viewBox="0 0 18 16"><rect x="1" y="4" width="16" height="8" rx="2" fill="#9aa0a6"/><circle cx="13.5" cy="8" r="1.3" fill="#9be84f"/></svg>',
        up: '<svg width="14" height="14" viewBox="0 0 14 14"><path d="M7 2L2 8h3v4h4V8h3z" fill="#fff"/></svg>',
        check: '<svg width="12" height="12" viewBox="0 0 12 12"><path d="M2 6l3 3 5-6" fill="none" stroke="#111" stroke-width="2.2" stroke-linecap="round"/></svg>'
    };

    let box = null;
    let cur = null;          // 지금 열린 요청 { id, req }
    let dir = '';
    let items = [];
    let picked = new Set();  // 여러 곡 고르기
    let focus = -1;          // 키보드로 고른 줄


    function el(tag, cls, parent, text) {

        const e = document.createElement(tag);

        if (cls) {

            e.className = cls;

        }

        if (text !== undefined) {

            e.textContent = text;

        }

        if (parent) {

            parent.appendChild(e);

        }

        return e;

    }


    function size(n) {

        if (!n) {

            return '';

        }

        if (n >= 1048576) {

            return (n / 1048576).toFixed(1) + ' MB';

        }

        return Math.max(1, Math.round(n / 1024)) + ' KB';

    }


    function fileIcon(name) {

        if (/\.(m3u8?)$/i.test(name)) {

            return ICON.list;

        }

        if (/\.(jpe?g|png|webp|bmp|gif)$/i.test(name)) {

            return ICON.image;

        }

        return ICON.file;

    }


    // -----------------------------------------------------------
    // 창 만들기
    // -----------------------------------------------------------

    function build() {

        box = el('div', 'pk-back hidden', document.body);

        const win = el('div', 'pk-win', box);
        const head = el('div', 'pk-head', win);

        box.ui = {};
        box.ui.title = el('div', 'pk-title', head);
        box.ui.close = el('button', 'pk-x', head, '✕');
        box.ui.close.type = 'button';
        box.ui.close.title = '닫기';
        box.ui.close.addEventListener('click', () => finish(null));

        const bar = el('div', 'pk-bar', win);

        box.ui.up = el('button', 'pk-btn pk-up', bar);
        box.ui.up.type = 'button';
        box.ui.up.title = '위 폴더로';
        box.ui.up.innerHTML = ICON.up;
        box.ui.up.addEventListener('click', () => {

            if (box.ui.up.dataset.to) {

                go(box.ui.up.dataset.to);

            }

        });
        box.ui.path = el('div', 'pk-path', bar);
        box.ui.mk = el('button', 'pk-btn', bar, '새 폴더');
        box.ui.mk.type = 'button';
        box.ui.mk.addEventListener('click', newFolder);

        const body = el('div', 'pk-body', win);

        box.ui.places = el('div', 'pk-places', body);
        box.ui.list = el('div', 'pk-list', body);

        const foot = el('div', 'pk-foot', win);

        box.ui.nameRow = el('div', 'pk-namerow', foot);
        el('span', 'pk-label', box.ui.nameRow, '파일 이름');
        box.ui.name = el('input', 'pk-name', box.ui.nameRow);
        box.ui.name.type = 'text';
        box.ui.name.spellcheck = false;
        box.ui.info = el('div', 'pk-info', foot);

        const btns = el('div', 'pk-btns', foot);

        box.ui.native = el('button', 'pk-btn pk-native', btns, '윈도우 창으로 열기');
        box.ui.native.type = 'button';
        box.ui.native.title = '윈도우 기본 창 (검색 · 네트워크 드라이브가 필요할 때)';
        box.ui.native.addEventListener('click', () => finish({ native: true, dir: dir }));
        box.ui.all = el('button', 'pk-btn', btns, '모두 선택');
        box.ui.all.type = 'button';
        box.ui.all.addEventListener('click', selectAll);
        el('span', 'pk-gap', btns);
        box.ui.cancel = el('button', 'pk-btn', btns, '취소');
        box.ui.cancel.type = 'button';
        box.ui.cancel.addEventListener('click', () => finish(null));
        box.ui.ok = el('button', 'pk-btn pk-ok', btns, '열기');
        box.ui.ok.type = 'button';
        box.ui.ok.addEventListener('click', confirm);

        box.addEventListener('mousedown', (e) => {

            if (e.target === box) {

                finish(null);

            }

        });
        box.ui.name.addEventListener('keydown', (e) => {

            if (e.key === 'Enter') {

                e.preventDefault();
                confirm();

            } else if (e.key === 'Escape') {

                e.preventDefault();
                finish(null);

            }

        });

        document.addEventListener('keydown', onKey, true);

    }


    // -----------------------------------------------------------
    // 열기 · 닫기
    // -----------------------------------------------------------

    async function open(id, req) {

        if (!box) {

            build();

        }

        if (cur) {

            api.pickerDone(cur.id, {});

        }

        cur = { id: id, req: req };
        picked = new Set();
        focus = -1;

        const what = req.folder ? '폴더' : (req.kind || '파일');

        box.ui.title.textContent = req.title || (req.save ? '저장' : what + ' 고르기');
        box.ui.ok.textContent = req.folder ? '이 폴더 선택' : (req.button || (req.save ? '저장' : '열기'));
        box.ui.nameRow.classList.toggle('hidden', !req.save);
        box.ui.all.classList.toggle('hidden', !req.multi);
        box.ui.mk.classList.toggle('hidden', !(req.save || req.folder));
        box.classList.remove('hidden');

        renderPlaces(await api.pickerPlaces());

        const st = await api.pickerStart(req.start);

        if (req.save) {

            box.ui.name.value = st.name || '';

        }

        await go(st.dir);

        if (req.save) {

            box.ui.name.focus();

            // 확장자 앞까지만 골라 두어 바로 이름을 고쳐 쓸 수 있게
            const dot = box.ui.name.value.lastIndexOf('.');

            box.ui.name.setSelectionRange(0, dot > 0 ? dot : box.ui.name.value.length);

        } else {

            box.ui.ok.focus();

        }

    }


    function finish(result) {

        if (!cur) {

            return;

        }

        api.pickerDone(cur.id, result || {});
        cur = null;
        box.classList.add('hidden');

    }


    // -----------------------------------------------------------
    // 목록 그리기
    // -----------------------------------------------------------

    function renderPlaces(list) {

        box.ui.places.innerHTML = '';

        for (const p of list) {

            const b = el('button', 'pk-place', box.ui.places);

            b.type = 'button';
            b.dataset.path = p.path;
            b.innerHTML = '<span class="pk-ico">' + (p.icon === 'drive' ? ICON.drive : ICON.folder) + '</span><span></span>';
            b.children[1].textContent = p.name;
            b.title = p.path;
            b.addEventListener('click', () => go(p.path));

        }

    }


    async function go(to) {

        const r = await api.pickerList(to, cur ? cur.req.exts : [], cur ? cur.req.folder : false);

        if (!r.ok) {

            info(r.error);

            return;

        }

        dir = r.dir;
        items = r.items;
        picked = new Set();
        focus = -1;
        box.ui.up.dataset.to = r.parent;
        box.ui.up.disabled = !r.parent;
        renderPath(r.dir, r.sep);
        renderList();

        for (const b of box.ui.places.children) {

            b.classList.toggle('on', b.dataset.path === dir);

        }

    }


    // 경로를 마디마다 눌러 갈 수 있게 (내 PC > 음악 > ...)
    function renderPath(d, sep) {

        box.ui.path.innerHTML = '';

        const parts = d.split(sep).filter((x, i) => x !== '' || i === 0);
        let acc = '';

        parts.forEach((part, i) => {

            if (i === 0) {

                acc = part === '' ? sep : part + sep;

            } else {

                acc = acc + (acc.endsWith(sep) ? '' : sep) + part;

            }

            const target = acc;

            if (i > 0) {

                el('span', 'pk-sep', box.ui.path, '›');

            }

            const b = el('button', 'pk-crumb', box.ui.path, part === '' ? sep : part);

            b.type = 'button';
            b.addEventListener('click', () => go(target));

        });

        box.ui.path.scrollLeft = box.ui.path.scrollWidth;

    }


    function renderList() {

        const L = box.ui.list;

        L.innerHTML = '';

        if (items.length === 0) {

            el('div', 'pk-empty', L, cur.req.folder ? '하위 폴더가 없습니다. 이 폴더를 고르려면 [이 폴더 선택]을 누르세요.' : '이 폴더에는 고를 파일이 없습니다.');

        }

        items.forEach((it, i) => {

            const r = el('div', 'pk-row' + (i % 2 ? ' alt' : ''), L);

            r.dataset.i = i;

            const ck = el('span', 'pk-ck', r);

            if (!cur.req.multi || it.dir) {

                ck.classList.add('none');

            }

            const ic = el('span', 'pk-ico', r);

            ic.innerHTML = it.dir ? ICON.folder : fileIcon(it.name);

            // 사진은 작은 미리보기로
            if (!it.dir && /\.(jpe?g|png|webp|bmp|gif)$/i.test(it.name)) {

                const im = el('img', 'pk-thumb', null);

                im.src = 'proxy://file/?p=' + encodeURIComponent(it.path);
                im.loading = 'lazy';
                ic.innerHTML = '';
                ic.appendChild(im);

            }
            el('span', 'pk-nm', r, it.name);
            el('span', 'pk-sz', r, it.dir ? '' : size(it.size));

            r.addEventListener('click', () => clickRow(i));
            r.addEventListener('dblclick', () => dblRow(i));

        });

        paint();

    }


    function paint() {

        const rows = box.ui.list.querySelectorAll('.pk-row');

        rows.forEach((r) => {

            const i = +r.dataset.i;

            r.classList.toggle('pick', picked.has(i));
            r.classList.toggle('focus', i === focus);

            const ck = r.querySelector('.pk-ck');

            ck.innerHTML = picked.has(i) && !ck.classList.contains('none') ? ICON.check : '';

        });

        const files = [...picked].filter((i) => items[i] && !items[i].dir);

        if (cur.req.folder) {

            info('고를 폴더: ' + dir);

        } else if (cur.req.save) {

            info('저장할 곳: ' + dir);

        } else if (cur.req.multi) {

            info(files.length ? files.length + '개 골랐습니다 · 한 번 누르면 고르기/빼기, 두 번 누르면 바로 열기' : '파일을 누르면 고르기 · 여러 개를 함께 고를 수 있습니다');

        } else {

            info(files.length ? items[files[0]].name : '파일을 고르세요');

        }

        box.ui.ok.disabled = !cur.req.folder && !cur.req.save && files.length === 0;

    }


    function info(t) {

        box.ui.info.textContent = t || '';

    }


    // -----------------------------------------------------------
    // 누르기
    // -----------------------------------------------------------

    function clickRow(i) {

        const it = items[i];

        focus = i;

        if (it.dir) {

            // 폴더는 한 번 누르면 들어간다
            go(it.path);

            return;

        }

        if (cur.req.save) {

            box.ui.name.value = it.name;

        } else if (cur.req.multi) {

            if (picked.has(i)) {

                picked.delete(i);

            } else {

                picked.add(i);

            }

        } else {

            picked = new Set([i]);

        }

        paint();

    }


    function dblRow(i) {

        const it = items[i];

        if (it.dir) {

            return;

        }

        if (cur.req.save) {

            box.ui.name.value = it.name;
            confirm();

            return;

        }

        picked.add(i);
        confirm();

    }


    function selectAll() {

        const files = items.map((it, i) => (it.dir ? -1 : i)).filter((i) => i >= 0);
        const allOn = files.length && files.every((i) => picked.has(i));

        picked = allOn ? new Set() : new Set(files);
        paint();

    }


    async function newFolder() {

        const name = await ask('새 폴더 이름', '새 폴더');

        if (!name) {

            return;

        }

        const r = await api.pickerMkdir(dir, name);

        if (r.ok) {

            await go(r.path);

        } else {

            info(r.error);

        }

    }


    async function confirm() {

        const req = cur.req;

        if (req.folder) {

            finish({ paths: [dir], dir: dir });

            return;

        }

        if (req.save) {

            let name = box.ui.name.value.replace(/[\\/:*?"<>|]/g, ' ').trim();

            if (!name) {

                box.ui.name.focus();
                info('파일 이름을 써 주세요');

                return;

            }

            // 확장자가 없으면 붙인다
            const ext = req.exts[0];

            if (ext && !new RegExp('\\.(' + req.exts.join('|') + ')$', 'i').test(name)) {

                name += '.' + ext;

            }

            const full = dir + (dir.endsWith('/') || dir.endsWith('\\') ? '' : (dir.indexOf('\\') >= 0 ? '\\' : '/')) + name;

            if (await api.pickerExists(full)) {

                const yes = await ask('"' + name + '" 파일이 이미 있습니다. 바꿔 쓸까요?', null);

                if (!yes) {

                    return;

                }

            }

            finish({ path: full, dir: dir });

            return;

        }

        const paths = [...picked].filter((i) => items[i] && !items[i].dir).map((i) => items[i].path);

        if (paths.length) {

            finish({ paths: req.multi ? paths : [paths[0]], dir: dir });

        }

    }


    // 작은 확인 · 이름 묻기 (같은 스킨 색으로)
    function ask(text, value) {

        return new Promise((resolve) => {

            const back = el('div', 'pk-ask', box);
            const w = el('div', 'pk-askwin', back);

            el('div', 'pk-asktext', w, text);

            let inp = null;

            if (value !== null) {

                inp = el('input', 'pk-name', w);
                inp.value = value;

            }

            const row = el('div', 'pk-btns', w);

            el('span', 'pk-gap', row);

            const no = el('button', 'pk-btn', row, '취소');
            const ok = el('button', 'pk-btn pk-ok', row, value === null ? '바꿔 쓰기' : '만들기');
            const done = (v) => {

                back.remove();
                resolve(v);

            };

            no.type = 'button';
            ok.type = 'button';
            no.addEventListener('click', () => done(null));
            ok.addEventListener('click', () => done(inp ? inp.value.trim() : true));

            if (inp) {

                inp.addEventListener('keydown', (e) => {

                    if (e.key === 'Enter') {

                        done(inp.value.trim());

                    } else if (e.key === 'Escape') {

                        e.stopPropagation();
                        done(null);

                    }

                });
                inp.focus();
                inp.select();

            } else {

                ok.focus();

            }

        });

    }


    function onKey(e) {

        if (!cur || box.classList.contains('hidden')) {

            return;

        }

        // 글자 칸(파일 이름 · 새 폴더 이름)에서는 그 칸이 직접 처리한다
        // (뒤 화면의 재생 단축키는 app.js 에서 이 창이 떠 있으면 건너뛴다)
        if (e.target.tagName === 'INPUT' || box.querySelector('.pk-ask')) {

            return;

        }

        e.stopPropagation();

        if (e.key === 'Escape') {

            e.preventDefault();
            finish(null);

        } else if (e.key === 'Backspace') {

            e.preventDefault();

            if (box.ui.up.dataset.to) {

                go(box.ui.up.dataset.to);

            }

        } else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && items.length) {

            e.preventDefault();
            focus = Math.max(0, Math.min(items.length - 1, focus + (e.key === 'ArrowDown' ? 1 : -1)));
            paint();

            const r = box.ui.list.querySelector('.pk-row.focus');

            if (r) {

                r.scrollIntoView({ block: 'nearest' });

            }

        } else if (e.key === 'Enter') {

            e.preventDefault();

            if (focus >= 0 && items[focus]) {

                if (items[focus].dir) {

                    go(items[focus].path);

                } else {

                    dblRow(focus);

                }

            } else {

                confirm();

            }

        }

    }


    api.onPickerOpen((id, req) => open(id, req));

})();
