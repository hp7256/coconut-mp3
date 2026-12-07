# cocoNut 광고 등록

cocoNut MP3 의 곡 사이 광고를 올리고 고치는 주인 전용 프로그램.
광고 목록은 저장소 `main` 의 `ads/ads.json`, 소리 · 그림은 `ads/` 폴더에 저장된다 (`ads/README.md` 참고).

- 실행 파일: `cocoNut-AdManager.zip` 안의 `cocoNut-AdManager.exe` + `bin/ffmpeg.exe` (소리를 mp3 로 바꿀 때 씀)
- 처음 한 번 GitHub 토큰(coconut-mp3 저장소, Contents 읽기 · 쓰기)을 넣으면 이 PC 에 암호화해 보관
- F1: 지금 화면의 도움말

## 빌드

`ads-manager/package.json` 의 버전을 올려 `main` 에 올리면 `.github/workflows/ads-manager.yml` 이
32비트 exe 를 만들어 릴리스 `ads-manager-v<버전>` 에 올린다 (cocoNut MP3 자동 업데이트의 "최신" 에는 영향 없음).
