# 2. 수집 즉시 반영 — 결과 · 넣을 공고 · 오늘 수집이 함께 쓰는 틀

[목차로](README.md) · 시안: R3·W3(`result-hd/r3`, `work-hd/w3`), 오늘 수집 L3(`live-hd/l3`, 결정 `live-hd/12-decision.md`), K1 `kit/final/l3.html`.

## 2.1 지금 있는 것

- 웹에는 즉시 반영 클라이언트가 없다. SSE·`EventSource`는 web·server·contracts 어디에도 없다. 다시 읽기는 운영자 수집 관제의
  TanStack Query `refetchInterval` 폴링 하나뿐이다(`api/operator/queries.ts`, `shared/lib/time-policy.ts`의 `collectionPoll`).
- #634(PR #790)는 웹이 아니라 수집 쪽이다: 공고마다 처음 본 시각(`ingest.attempt_first_seen`)·원천 등록 시각(`posted_at`)과 지연 view
  (`monitoring.auction_latency`)를 남겼다. 시각 사실은 남았지만 API 역할이 읽지 못해(§2.3) 화면은 mart 열로 받는다. 클라이언트 코드는 없다.
- 수집 회차의 실제 기록은 `ingest.run`(`run_id` uuid, `mode`, `status` planned·running·failed·validated·published, `started_at`, `ended_at`)이다
  (L3 결정: 회차는 `ingest.run` 실제 기록만 쓴다). 지금 이것을 읽는 서버 코드는 운영자 수집 관제(`operations` 모듈) 하나다.
- 결정 문서 둘이 지금은 즉시 반영을 막는다: ADR 0106 L105 "화면을 열 때 한 번 읽고 실시간 갱신은 하지 않는다", map-design.md:543 "실시간 연출 하지 않는다". → §[07](07-slices-and-docs.md) 문서 변경. 12-13 실측에서 `attempt_first_seen`은
  12-11 하루 한 번 채워진 뒤라 과거 성수기 재현에는 못 쓰고, 앞으로 쌓이는 값은 쓴다.

## 2.2 방식 — 폴링 한 줄 + 바뀐 것만 받기 (SSE 아님)

**고른 것.** 화면이 보이는 동안 30초마다 가벼운 **수집 표지(watermark)** 하나를 읽고, 표지가 바뀌었을 때만 그 화면의 **바뀐 줄 읽기**를
부른다.

| 후보 | 버린 까닭 |
|---|---|
| SSE(Nest `@Sse`) | 수집이 회차 단위(성수기 수 분, 비수기 20~60분에 한 번)라 몇 초 빨라질 것이 없다. 오래 붙는 연결이 Cloudflare·ingress의 버퍼링과 시간 제한, pod 재시작, Cache Components와 각각 부딪친다. 발행 쪽에 LISTEN/NOTIFY나 사건 줄을 새로 들여야 한다 |
| WebSocket | 같은 까닭 + 양방향이 필요 없다 |
| 화면 전체 `refetchInterval` | 결과 한 달·넣을 공고 30일 목록을 30초마다 통째로 받는다. 성수기 계정 10곳 × 수백 줄 × 열린 탭 수 |

- 표지 주기 30초는 수집 회차(성수기 수 분)보다 촘촘하고, 줄이 늦게 들어와도 30초 안이다. 탭이 숨으면 멈추고(`refetchIntervalInBackground: false`)
  다시 보이면 곧바로 한 번 읽는다(`refetchOnWindowFocus`). 시각은 `shared/lib/time-policy.ts`에 `intakePoll`로 이름 붙여 둔다.
- 되돌리기 조건: 2분 감시 줄(`eatbid-watch`, ADR 0115)이 켜져 회차가 2분이 되고 사장님이 "늦게 뜬다"고 하면 주기를 줄이거나 SSE를 다시 본다.

## 2.3 새 operation 둘

**① 수집 표지** — `intake.status` · `GET /v1/intake/status` (resource `intake`, 새 contract family)

- 입력: 없음(계정 무관 공개 사실). 응답 200 `IntakeStatusV1Response`:
  - `notices`·`results` 각각 `{ state: 'fresh' | 'collecting' | 'late' | 'unknown', lastPublishedAt: Instant | null, runningSince: Instant | null }`.
    **늦음 판정은 서버가 한다**(§2.5). web은 문턱 숫자를 갖지 않고 `state`만 그린다.
  - `visible`: `{ openAuctionBuildId, roundSummaryBuildId }` — 화면이 실제로 읽는 활성 mart build(`mart.build` `status='active'`).
    **run이 발행돼도 build가 바뀌기 전에는 화면에 줄이 없다.** 그래서 "새 줄이 있다"는 판정은 run이 아니라 활성 build 변화로 하고,
    run은 `마지막 수집` 시각과 `수집 중`·`수집 늦음`에만 쓴다.
  - `asOf`: 서버가 읽은 시각. 401·503은 Problem.
- 원천은 `ingest.run` + `ingest.collection_source`(둘 다 `eatbid_api`가 이미 읽을 수 있다). 회차는 **workflow 하나 = 회차 하나**로 묶는다
  (한 수집 workflow가 run 여러 줄을 남긴다). `mode`가 replay·backfill인 run은 뺀다 — 재처리가 돌 때 `수집 중`으로 보이면 안 된다.
  수집 원천 → 갈래(새 공고·개찰 결과) 대응은 `collection_source`가 소유하고 서버 상수로 이름을 다시 적지 않는다.
- 시각은 Temporal Instant 문자열, build id는 양의 10진 문자열(ADR 0018).
- **캐시.** web은 이 응답을 `use cache`로 두지 않는다 — 공개 사실이어도 지금 web의 서버 읽기는 `privateServerRequest`(로그인 쿠키 동반)라
  Cache Components 규칙상 캐시 밖이다(apps/web AGENTS). 서버 쪽 재사용도 두지 않는다 — 인덱스 한 번 읽기라 싸고, run 상태는 build와 따로 바뀌어 캐시 키를 잡을 수 없다.
- 서버: 새 모듈을 만들지 않고 이미 `ingest.run`을 읽는 `operations` 모듈에 application `IntakeStatusReader` port와
  `infrastructure/drizzle/drizzle-intake-status-reader.ts`를 더한다(운영자 수집 관제와 같은 원천, 다른 공개 범위).
  `ingest.run`에는 지금 `(mode, status, ended_at)` 인덱스가 없다 → `ingest_run_mode_status_ended_idx (mode, status, ended_at desc)`를 L1에 넣는다.

**② 바뀐 줄 읽기** — 화면마다 기존 목록 operation에 `since`를 더하지 않고 **새 operation**으로 둔다(응답 key 더하기가 옛 web을 깨는 일 —
메모 "응답 key 추가"). 이름은 화면 절(§3·§4·§5)이 정한다. 공통 꼴:
- 입력 `sinceBuildId`(그 build에 없고 지금 활성 build에 있는 줄) + 화면 조건. 응답 `{ kind: 'rows', ids, throughBuildId, asOf }` 또는
  `{ kind: 'reload', asOf }`.
- **바뀐 줄은 id만 돌려준다.** 넣을 공고의 값 칸은 값 장부 기록(사용자가 본 값, ADR 0062)을 함께 남기는 목록 읽기를 거쳐야 하므로,
  화면은 받은 id를 끼우는 순간 그 목록 operation을 `ids=` 조건으로 한 번 더 부른다. 값이 장부 밖으로 새는 길을 만들지 않는다.
- **비교 대상.** 활성 build가 둘 이상 건너뛰었어도 `sinceBuildId`가 `mart.build`에 남아 있으면(보존 7일) 그 build와 anti-join한다. 지워졌으면
  `reload`. 화면은 `reload`를 받아도 목록을 갈아엎지 않고 머리에 `새 공고가 있어요 · 다시 불러오기`를 띄워 사용자가 누를 때 읽는다(보고 있는 줄이 사라지지 않게).
- 줄이 너무 많으면(예: 성수기 07시 800건) 같은 `reload`로 돌려준다.
- **들어온 시각.** `ingest.attempt_first_seen`은 API 역할이 읽지 못한다(dataplane·grafana만). 그래서 시각도 mart가 싣는다: 열린 공고
  snapshot에 `first_visible_at`(그 줄이 처음 들어간 build의 활성화 시각 — dataplane이 앞 build에서 이어 받음) 열을 더한다(조각 M0).
  결과 쪽은 회차 요약 줄에 `result_visible_at`을 같은 방식으로 둔다. 화면 `N분 전 들어옴`과 머리 `마지막 수집 N분 전`이 같은 서버 시계를 쓴다.
  앞 build가 없는 첫 build의 줄은 `null` → 줄 표지 없음.
- **결과 탭의 바뀜.** 결과는 새 줄보다 "명단 대기 → 결과"로 바뀐 줄이 대부분이라 줄 존재가 아니라 줄 상태 표시값(결과 union·명단 발행 여부)을
  build 사이에서 비교한다(§4.2 ②).

## 2.4 웹 — 공용 틀 하나, 화면은 꽂기만

```text
capabilities/live-intake/            ← 세 화면이 쓰는 독립 의도(멈춤·알림·강조)라 capability로 둔다
  index.ts
  hooks/use-intake-status.ts         ② 표지 폴링 하나(30초, 보일 때만)
  hooks/use-live-rows.ts             ② 활성 build가 바뀌면 화면이 준 queryOptions(sinceBuildId)로 바뀐 줄을 받아 쌓음
  utils/present-intake.ts            ① 서버 `state` → 문장 고르기(판정은 하지 않음)
  utils/merge-rows.ts                ① 받은 줄을 목록에 끼우는 순수 함수(정렬 키·중복 제거·조건 밖 가르기)
  components/intake-header.tsx       ③ role=status 건수 문장 + 마지막 수집 N분 전 + 멈춤 단추 + 보기 링크
  components/arrived-mark.tsx        ③ 줄 표지 `방금 들어옴`/`N분 전 들어옴`, 한 번 도는 강조
```

- **멈춤.** 아이콘 `Toggle` 하나. 이름은 늘 `자동 반영 멈춤`이고 `aria-pressed`가 멈춤을 말하며, 팁 글이 하는 일(`자동 반영 멈추기` /
  `자동 반영 다시 켜기`)을 말한다(L2 #918 — 눌림 단추는 이름을 바꾸지 않는다는 WAI-ARIA 꼴을 따랐다). 멈춰도 표지 폴링과 바뀐 줄 받기는 계속하고
  화면에 끼우지만 않는다(멈춘 동안 받은 줄은 대기열). 머리에 `새 결과 N건`, 다시 켜면 대기열을 끼우고 초점을 첫 줄 링크로 옮긴다.
  멈춤은 탭 수명 동안만(새로 열면 켜짐) — 주소·저장소에 남기지 않는다.
- **사용자가 보고 있을 때.** 목록을 내렸거나 줄에 초점이 있으면 끼우지 않고 `새 N건 · 맨 위로`에서 기다린다(L3 결정). 기존 줄은 transform으로만
  움직이고 CLS 0(`content-visibility`·고정 줄 높이 40).
- **화면 낭독기.** `role="status"` + `aria-atomic`에는 건수 문장 하나(`결과 3건 들어옴`)만. 건수가 바뀔 때만 글이 바뀐다.
  `마지막 수집 N분 전`은 status 밖 보통 글이라 1분마다 늙어도 읽히지 않는다. 자동 반영은 초점을 옮기지 않는다.
- **강조.** 그 줄에만 한 번 도는 keyframes(1.2초 옅은 파랑 → 0.8초에 걷힘), `animationend` + 2.1초 타이머로 클래스를 거둔다(숨은 탭 대비).
  움직임 줄이기 설정은 따르지 않는다(사장님 12-12). 깜빡임·소리 없음.
- **조건 밖.** 들어온 줄이 지금 조건 밖이면 머리 `새 공고 2건 · 지금 조건 밖` + `조건 지우기`(W3).
- **표지·건수 수명.** 들어온 줄 표지와 머리 건수는 수집 뒤 30분까지 둔다. 오늘 수집은 마지막 회차의 줄을 10분 표시(L3).

## 2.5 수집 상태 넷 — 보통 · `수집 중` · `수집 늦음` · 모름

판정은 **서버 application**(`IntakeStatusReader`를 부르는 use case)이 하고 응답 `state`로 내보낸다. 문턱 숫자는 서버 상수 한 곳이다.

| 상태 | 서버 판정 | 화면 |
|---|---|---|
| `fresh` | 마지막 발행 회차 끝 + 30분 > 지금 | `마지막 수집 N분 전` |
| `collecting` | 도는 회차가 있고 시작 90분 안 | `수집 중 · 10:05 시작` (오늘 수집만 띄움. 결과·넣을 공고는 보통과 같게) |
| `late` | 마지막 발행 회차 + 30분 ≤ 지금 **그리고** (도는 회차 없음 또는 도는 회차가 90분 넘음) | 글 한 단 진하게 + `eaT에서 확인`(새 창) |
| `unknown` | 원천을 못 읽음 | `마지막 수집 –`, 목록은 그대로. 표지 자체를 못 읽으면 web도 이 갈래 |

- **도는 회차가 있으면 30분이 지나도 늦음이 아니다.** 성수기 회차 하나가 40~66분 걸린다(#907). 끝난 회차 기준 30분만 보면 성수기 아침마다
  정상 수집이 `수집 늦음`으로 뜬다. 오늘 수집 L3 결정은 "끝난 회차 없이 90분"이었고 이번 brief는 30분이라, 두 기준을 위처럼 묶었다 → 질문 Q3.
- 비수기 밤·주말처럼 회차가 원래 드문 시간은 예약 시각표를 모르면 늦음과 가를 수 없다. 첫 판은 업무 시간(07~21시 KST) 밖이면 `late` 대신
  `fresh`/`collecting`만 낸다(시각표는 서버 상수가 아니라 Argo 예약을 읽는 것이 맞지만 그 읽기는 이 계획 밖 → 후속).

## 2.6 조각

계약·서버 조각은 `registry.ts`·`openapi.json`·모듈 파일을 함께 만지므로 **한 줄(lane)로 차례로** 간다(§7.3). 마이그레이션도 M0 한 줄.

| 조각 | 내용 | owned path | 앞 | 병렬 | 시험 |
|---|---|---|---|---|---|
| L1 수집 표지 계약·서버 | `intake` contract family, `intake.status`, operations 모듈 port·adapter·판정 use case | `packages/contracts/src/api/v1/intake/**`, `apps/server/src/modules/operations/**/intake-*` | M0(인덱스) | 웹 조각과 병렬, 계약 lane 첫 칸 | 계약 check 셋, 판정 표 단위(시계 주입), PostgreSQL 통합(run 없음·도는 중·늦음·replay 뺌·한 workflow 여러 run) |
| L2 live-intake capability | 폴링 hook, 문장 고르기, 머리·표지 부품, `ids=` 다시 읽기 | `apps/web/src/capabilities/live-intake/**`, `shared/lib/time-policy.ts` | L1 | — | 멈춤·대기열·초점·`reload` 배너 e2e, status 글이 분마다 안 바뀜(시계 주입) |

## 2.7 위험 — 성수기 수집 지연(#907)

| 위험 | 닿는 것 | 대응 |
|---|---|---|
| 성수기 수집 한 회차가 40~66분 걸린다(#907, 원인 조사 중). 즉시 반영은 회차 끝·build 활성화에 묶이므로 **화면 쪽 30초 폴링은 지연을 줄이지 못한다** | 결과 `방금 들어옴`, 넣을 공고 새 공고, 오늘 수집 회차 띠 | 설계는 지연을 숨기지 않고 보이는 쪽: `수집 중 · 10:05 시작`(오늘 수집), 머리 `마지막 수집 N분 전`. 화면 약속 문구에 "곧"·"바로" 같은 시간 약속을 쓰지 않는다 |
| 늦음 문턱(30분·90분)이 성수기 실제 회차 길이에 맞지 않으면 정상인데 `수집 늦음`이 뜨거나, 진짜 멈춤을 늦게 알린다 | `수집 늦음` 한 단 진하게, 운영자 문의 | 문턱은 서버 상수 하나(§2.5)라 #907 결과가 나오면 한 곳만 고친다. L1 PR에 11월 성수기 `ingest.run` 회차 길이 분포를 재 적는다 |
| 회차가 길면 한 번에 수백 줄이 들어와 목록이 크게 바뀐다(11-18 08시 800건) | 넣을 공고·오늘 수집 | `reload` 배너(§2.3)와 회차별 상위 3줄(§5.5). 자동으로 목록을 갈아엎지 않는다 |
| 원인이 수집기 동시성이면 해결이 2분 감시 줄(ADR 0115)·회차 쪼개기로 가고, 회차가 짧아지면 30초 폴링이 줄 들어옴보다 느려 보일 수 있다 | 표지 주기 | §2.2 되돌리기 조건 — 주기를 줄이거나 SSE를 다시 본다. 이 계획은 #907 결과를 막지 않고 기다리지도 않는다 |

- 오늘 수집 머리의 "늦게 받음" 표시 문구는 #907 결과가 나올 때까지 열려 있다(디자인 인계 "열린 결정"). L1·A4는 서버 `state`만 그리므로 문구가 바뀌어도 상태 사전(`state-words`) 한 줄만 고친다.
