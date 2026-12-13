// cocoNut MP3 정보 창: 버전은 주소 뒤 ?v= 로 받는다
// 이메일을 누르면 복사, [확인] · Enter · Esc 로 닫고, F1 을 누르면 이 창의 설명을 펼친다

(function () {

    const v = new URLSearchParams(location.search).get('v') || '';

    document.getElementById('ver').textContent = 'cocoNut MP3 v' + v;
    document.getElementById('ok').onclick = () => window.close();

    // 이메일을 누르면 클립보드에 복사 (main 이 제목을 보고 복사한다)
    document.querySelectorAll('.em').forEach((el) => {

        el.onclick = () => {

            const mail = el.textContent;

            document.title = 'copy:' + mail + ':' + Date.now();
            el.classList.add('done');
            el.textContent = mail + '  ✓ 복사됨';
            document.getElementById('hint').textContent = '복사했습니다. 메일 받는 사람 칸에 붙여 넣으세요';

            setTimeout(() => {

                el.classList.remove('done');
                el.textContent = mail;
                document.title = 'cocoNut MP3 정보';

            }, 1800);

        };

    });
    document.getElementById('ok').focus();

    window.addEventListener('keydown', (e) => {

        if (e.key === 'F1') {

            e.preventDefault();
            document.body.classList.toggle('help');

            // 창 크기는 main 이 제목을 보고 맞춘다
            document.title = document.body.classList.contains('help') ? 'help' : 'nohelp';

        } else if (e.key === 'Escape' || e.key === 'Enter') {

            window.close();

        }

    });

})();
