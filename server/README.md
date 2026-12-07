# cocoNut MP3 집계 서버

PC 프로그램이 하루 한 번 보내는 알림(기기 번호, 버전, 윈도우 종류)을 모아
설치 수 · 오늘 켠 수 · 버전별 · 나라별 숫자를 보여 준다.
나중에 곡 사이 광고 설정도 이 서버가 내려 준다.

- 만든 것: Cloudflare Workers + D1 (무료 사용량 안에서 동작)
- 저장하는 것: 무작위 기기 번호, 버전, 윈도우 종류, 나라(두 글자), 처음 · 마지막으로 켠 날짜
- 저장하지 않는 것: IP 주소, 이름, 파일 목록 등 개인정보

## 주소

| 주소 | 내용 |
|---|---|
| `POST /v1/ping` | 프로그램이 보내는 알림 |
| `GET /admin` | 관리 화면 (비밀번호: 저장소 비밀값 `STATS_ADMIN_PASSWORD`, 사용자 이름은 아무거나) |

## 배포

`main` 에 `server/` 가 바뀌어 올라가면 `.github/workflows/server-deploy.yml` 이 자동으로 올린다.
저장소 비밀값 세 개가 있어야 한다: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `STATS_ADMIN_PASSWORD`.

배포가 끝나면 주소는 `https://coconut-stats.<내 workers 이름>.workers.dev` 이고,
이 주소를 PC 프로그램 `main.js` 의 `STATS_URL` 에 넣고 빌드하면 집계가 시작된다.

## 내 컴퓨터에서 시험

```
cd server
npm install
npx wrangler d1 migrations apply coconut-stats --local
echo ADMIN_PASSWORD=test1234 > .dev.vars
npx wrangler dev --local
```
