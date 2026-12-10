# Cloudflare 쪽 점검 화면

사이트가 재시작·마이그레이션·호스트 재부팅으로 응답하지 못하면 지금은 Cloudflare 기본 오류 화면(영문 502·1033)이 보인다.
이 폴더는 그 자리에 낼 점검 화면이다(#486). 저장소에 두기만 했고 **Cloudflare에 걸지는 않았다** — 계정 설정은 사람이 한다.

| 파일 | 쓰임 |
|---|---|
| `maintenance.html` | 바깥 자원을 부르지 않는 한 장짜리 점검 화면. 문장은 상태 사전 `page.maintenance`와 같다 |
| `maintenance-worker.js` | 무료 요금제용 Worker. origin이 죽었을 때만 화면 요청에 점검 화면을 503으로 낸다 |

## 거는 길

요금제에 따라 둘 중 하나다.

1. **유료 요금제(Pro 이상)**: Rules → Custom Errors에서 `maintenance.html`을 custom error asset으로 올리고,
   식 `(http.response.code ge 500 and http.response.code le 599) and not starts_with(http.request.uri.path, "/api/")`에
   그 asset을 내는 규칙을 만든다([Custom Errors 문서](https://developers.cloudflare.com/rules/custom-errors/)).
2. **무료 요금제**: `maintenance-worker.js`를 Worker로 올리고(wrangler에서 `.html`을 text 모듈로 묶는다) 경로 `eatbid.net/*`에
   건다. Workers 무료 한도는 하루 10만 요청이다 — 넘으면 Worker가 실패하므로 걸기 전에 하루 요청 수를 확인한다.

걸고 나면 web 파드를 0으로 줄인 dev 환경이나, 운영이면 예정된 재시작 때 `curl -I https://eatbid.net/work`가 503과 점검 화면을
돌려주는지 본다.

## 가동 감시

밖에서 사이트를 두드리는 감시는 이미 있다. Better Stack Uptime의 HTTP 모니터가 `https://eatbid.net/today`를 3분마다 받고,
끊기면 메일로 알린다(EAT-171, [`docs/superpowers/plans/2026-09-16-observability-heartbeat-and-shape.md`](../../docs/superpowers/plans/2026-09-16-observability-heartbeat-and-shape.md) 1단계).
같은 계정의 heartbeat가 클러스터 안 기대 검사의 끊김을 잡는다. 모니터가 살아 있는지는 Better Stack 화면에서 사람이 확인한다.
