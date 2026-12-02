# cocoNut MP3 - 안드로이드

PC 버전(Electron)의 붐박스 화면을 그대로 휴대폰에서 쓰는 안드로이드 앱입니다.

## 구조

```
android/
    app/src/main/java/com/cladco/coconut/
        MainActivity.kt     ← 앱 화면 (WebView 에 붐박스 화면을 띄움, 가로 고정, 전체 화면)
        Bridge.kt           ← 화면(JS) ↔ 안드로이드 다리 (PC 의 main.js 역할)
        LocalMedia.kt       ← 휴대폰 음악 파일을 화면의 재생기에 넘겨 줌 (앞뒤 이동 지원)
        Log.kt              ← 문제 기록 (앱 폴더의 log.txt)
    web/
        android.html        ← 안드로이드용 시작 화면 (PC 의 index.html 대신)
        android-api.js      ← 안드로이드용 window.api + 터치를 마우스 신호로 바꾸기
        android.css         ← 안드로이드 전용 화면 조정
        skins-portrait.js   ← 세로 화면 스킨 좌표표
        skins/p1/           ← 세로 스킨 1 그림 (라디오 다이얼)
        skins/p2/           ← 세로 스킨 2 그림 (카세트 덱)
    tools/make-portrait1.py ← 세로 스킨 1 그림 정리 (python3 make-portrait1.py 원본.png 결과폴더)
    tools/make-portrait2.py ← 세로 스킨 2 그림 정리 (python3 make-portrait2.py 원본.png 결과폴더)
```

## 화면 방향

- 세로: 세로 스킨 1 (라디오 다이얼) · 세로 스킨 2 (카세트 덱). 메뉴(≡)에서 바꾼다.
  스킨 2 는 유튜브 · 라디오일 때 카세트 자리에 링크 칸과 목록이 겹쳐 보인다.
- 가로: 스킨 1 · 2 (몸체 비율을 지키고 남는 양옆은 검게)
- 휴대폰을 돌리면 소리가 끊기지 않고 스킨만 바뀝니다.

화면 코드(app.js, skins.js, audio.js, style.css, 스킨 이미지)는 PC 버전의 `renderer` 폴더를
그대로 가져다 씁니다. 그래서 PC 화면을 고치면 안드로이드에도 같이 반영됩니다.

## 조작 (PC 와 다른 점)

| PC | 안드로이드 |
|---|---|
| 마우스 오른쪽 버튼 메뉴 | 화면을 길게 누르기 |
| 더블클릭 (곡 재생 · 앨범 사진) | 두 번 톡톡 |
| 노브 잡고 돌리기 | 손가락으로 노브를 잡고 돌리기 |
| 파일 고르기 창 | 휴대폰 기본 파일 고르기 창 |
| 창 최소화 | 뒤로 버튼 또는 ─ 버튼 (소리는 계속) |

## 단계

1. 스킨 화면 + 휴대폰 MP3 재생 ← 지금
2. 라디오 (ExoPlayer), 화면을 꺼도 계속 재생, 잠금화면 버튼
3. 유튜브 · 사운드클라우드 링크 재생 · 음원 저장
4. 녹음, APK 배포

## 만들기 (APK)

Android Studio 로 `android` 폴더를 열거나, 명령으로

```
cd android
./gradlew assembleDebug
```

결과: `android/app/build/outputs/apk/debug/app-debug.apk`
