// 이미 실행 중 알림: [확인] · Enter · Esc 로 닫고, 5초 뒤 저절로 닫힌다
// F1 을 누르면 이 창의 설명을 펼친다 (보는 동안은 저절로 닫지 않음)

(function () {

    let left = 5;
    let timer = null;

    function close() {

        window.close();

    }


    function tick() {

        left--;
        document.getElementById('sec').textContent = String(left);

        if (left <= 0) {

            close();

        }

    }

    timer = setInterval(tick, 1000);
    document.getElementById('ok').onclick = close;
    document.getElementById('ok').focus();

    window.addEventListener('keydown', (e) => {

        if (e.key === 'F1') {

            e.preventDefault();
            document.body.classList.toggle('help');

            if (timer) {

                clearInterval(timer);
                timer = null;
                document.querySelector('.hint').textContent = 'F1 도움말 · [확인] 을 누르면 닫힘';

            }

            // 창 크기는 main 이 제목을 보고 맞춘다
            document.title = document.body.classList.contains('help') ? 'help' : 'cocoNut MP3';

        } else if (e.key === 'Enter' || e.key === 'Escape') {

            close();

        }

    });

})();
