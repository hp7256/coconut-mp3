// cocoNut MP3 정보 창: 버전은 주소 뒤 ?v= 로 받는다
// [확인] · Enter · Esc 로 닫고, F1 을 누르면 이 창의 설명을 펼친다

(function () {

    const v = new URLSearchParams(location.search).get('v') || '';

    document.getElementById('ver').textContent = 'cocoNut MP3 v' + v;
    document.getElementById('ok').onclick = () => window.close();
    document.getElementById('ok').focus();

    window.addEventListener('keydown', (e) => {

        if (e.key === 'F1') {

            e.preventDefault();
            document.body.classList.toggle('help');

            // 창 크기는 main 이 제목을 보고 맞춘다
            document.title = document.body.classList.contains('help') ? 'help' : 'cocoNut MP3 정보';

        } else if (e.key === 'Escape' || e.key === 'Enter') {

            window.close();

        }

    });

})();
