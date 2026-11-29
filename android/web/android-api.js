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
        portraitSkin: 'skin2p',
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
        onYtCached: on('yt:cached'),
        ytExtract: ask('ytExtract'),
        onYtProgress: on('yt:progress'),
        onSkinChange: on('skin:change'),
        minimize: send('minimize'),
        maximize: () => {},
        editMenu: () => {},
        close: send('close'),
        showMenu: send('showMenu'),
        dragStart: () => {},
        dragEnd: () => {},
        zoom: () => {},
        ytBrowse: ask('ytBrowse'),
        clipRead: ask('clipRead'),
        ytPauseBrowser: () => {},
        onYtUrl: on('yt:url'),
        radioStop: send('radioStop'),
        radioCheck: ask('radioCheck'),
        coverPick: ask('coverPick'),
        coverReset: ask('coverReset'),
        coverGet: ask('coverGet'),
        onCoverMenu: on('cover:menu'),
        filesDropped: () => Promise.resolve(null),
        plSave: ask('plSave'),
        plMenuPopup: send('plMenuPopup'),
        plLoad: ask('plLoad'),
        onPlMenu: on('pl:menu'),
        onUpdMsg: on('upd:msg'),
        saveRecording: (data, label) => call('saveRecording', null, label),
        onHelp: on('help:toggle')
        // onPickerOpen 은 만들지 않는다 → PC 용 파일 고르기 창(picker.js)은 쓰지 않고 안드로이드 기본 창을 쓴다
    };

    // 다시 앱으로 돌아왔을 때 (유튜브 링크 복사 후 등)
    on('app:resume')(() => window.dispatchEvent(new Event('focus')));


    // -----------------------------------------------------------
    // 터치 → 마우스
    // 화면 코드는 마우스(누르기 · 끌기 · 오른쪽 버튼 · 더블클릭) 기준이라
    // 손가락 동작을 같은 마우스 신호로 바꿔 보낸다.
    //   누르고 끌기  → mousedown · mousemove · mouseup (다이얼, 스크롤바)
    //   길게 누르기  → contextmenu (PC 의 오른쪽 버튼 메뉴)
    //   두 번 톡톡   → dblclick (재생목록 곡 재생, 앨범 사진 바꾸기)
    // -----------------------------------------------------------

    let lastTouch = 0;
    let longTimer = 0;
    let longFired = false;
    let start = null;
    let lastTap = { t: 0, el: null };

    const LONG_MS = 600;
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


    document.addEventListener('touchstart', (e) => {

        lastTouch = Date.now();

        if (e.touches.length !== 1) {

            clearTimeout(longTimer);

            return;

        }

        const t = e.touches[0];

        start = { x: t.clientX, y: t.clientY, el: e.target, moved: false };
        longFired = false;
        mouse('mousedown', e.target, t);

        clearTimeout(longTimer);

        longTimer = setTimeout(() => {

            if (start && !start.moved) {

                longFired = true;
                mouse('contextmenu', start.el, { clientX: start.x, clientY: start.y, screenX: start.x, screenY: start.y }, 2);

            }

        }, LONG_MS);

    }, { capture: true, passive: true });


    document.addEventListener('touchmove', (e) => {

        lastTouch = Date.now();

        if (!start || e.touches.length !== 1) {

            return;

        }

        const t = e.touches[0];

        if (Math.abs(t.clientX - start.x) > MOVE_PX || Math.abs(t.clientY - start.y) > MOVE_PX) {

            start.moved = true;
            clearTimeout(longTimer);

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
