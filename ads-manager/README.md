# cocoNut 광고 등록

cocoNut MP3 의 곡 사이 광고를 올리고 고치는 주인 전용 프로그램.
광고 목록은 저장소 `main` 의 `ads/ads.json`, 공지는 `ads/notice.json`, 소리 · 그림은 `ads/` 폴더에 저장된다 (`ads/README.md` 참고).
데코데스크 관리자 창과 같은 방식으로, 이 PC 의 **git 과 GitHub 로그인**으로 올린다 (토큰 없음).

- 실행 파일: `cocoNut-AdManager.zip` 안의 `cocoNut-AdManager.exe` + `bin/ffmpeg.exe` (소리를 mp3 로 바꿀 때 씀)
- 필요한 것: Git for Windows (https://git-scm.com/download/win). 처음 올릴 때 뜨는 GitHub 로그인 창에서 한 번 로그인
- 저장소의 `ads` 폴더만 `%APPDATA%\cocoNut Ad Manager\release` 에 받아 두고, 올릴 때 커밋 · push
- 소리 · 그림: 파일을 고르면 저장소에 올리고(소리는 mp3 로 바꿈), https 주소를 넣으면 주소 그대로 씀
- 시험용: 환경 변수 `COCONUT_GIT_URL` 로 다른 저장소(예: 로컬 bare 저장소)를 쓸 수 있음
- F1: 지금 화면의 도움말

## 빌드

`ads-manager/package.json` 의 버전을 올려 `main` 에 올리면 `.github/workflows/ads-manager.yml` 이
32비트 exe 를 만들어 릴리스 `ads-manager-v<버전>` 에 올린다 (cocoNut MP3 자동 업데이트의 "최신" 에는 영향 없음).
