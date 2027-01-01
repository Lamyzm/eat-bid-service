---
id: OPERATION-BUDGET
status: active
canonical_for: operation-performance-budget-and-load-model
last_reviewed: 2026-12-31
review_trigger: tier-numbers-load-model-or-peak-season-measurement-change
---

# operation 성능 기준과 동시 1,000명 모형

결정은 [ADR 0125](../adr/0125-operation-performance-budget-declared-and-checked.md)이 소유한다. 이 문서는 등급 숫자를 낳은 용량 모형,
PR 검사의 셈 규칙, 기준을 넘는 operation을 다루는 절차를 적는다. 선언 자체는 `packages/contracts/src/operations/operation-budgets.ts`에 있다.

## 1. 무엇을 어디서 지키나

| 기준 | 지키는 곳 | 주기 | 근거가 결정적인가 |
|---|---|---|---|
| 기준 선언이 빠짐없음 | `packages/contracts/src/operations/operation-budgets.test.ts` | PR마다 | 예 |
| 요청당 SQL 문장 수 | `apps/server/src/testing/read-plan.integration.test.ts`의 operation 검사 | PR마다 | 예(같은 코드면 같은 수) |
| 요청당 추정 읽는 행 | 같은 시험(운영 통계 주입 + 운영 planner 설정 + `EXPLAIN`) | PR마다 | 예(같은 통계면 같은 계획) |
| p95 서버 지연, 오류율 | 부하 시험(`tools/load/`, Argo `eatbid-load-test`) | 정기 | 아니오(기계·캐시에 따라 흔들림) |
| 운영 실제 p95, SQL 수 | 서버 `request_completed`의 `durationMs`·`sqlStatements`. `pnpm ops:speed`가 operation마다 등급과 견준다([진단 지도](diagnosis-map.md)) | 항상 | 운영 사실(요청이 20개보다 적으면 판정하지 않음) |

## 2. 등급표 읽는 법

등급 숫자는 선언 파일의 `operationBudgetTiers`가 원천이다. 여기에 사본을 두지 않는다. 고를 때의 기준은 이렇다.

- `session`: 화면마다 부르는 세션·내 계정 상태. 가장 싸야 한다.
- `list`: 화면 한 장의 목록·건수·폴링. 넣을 공고 바뀐 줄처럼 30초마다 부르는 것도 여기다.
- `detail`: 공고·학교·업체·지역 상세 칸과 공용 분석(mart).
- `extension`: 확장이 eaT 화면 옆에서 기다리며 부르는 값.
- `analysis`: 계정·사업장마다 다른 계산(오늘 판·장부·지역 분석). 응답 단위 재사용이 금지된 곳이라 숫자가 크다.
- `write`: 명령. 쓰기 operation 측정은 아직 없다(ADR 0125 결정 3).
- `operator`: 운영자 전용. 사람 몇 명이라 느슨하다. 경로가 `me`여도 운영자 전용이면 이 등급이다.
- `probe`: health.

## 3. 추정 읽는 행의 셈

`apps/server/fixtures/read-plan/plan-rows.ts`가 소유한다. 요청 하나가 보낸 `SELECT`·`WITH` 문장마다 `EXPLAIN (FORMAT JSON, VERBOSE)`를
떠서 더한다.

- 순차 훑기는 표 전체 행(`reltuples`, 운영 값으로 주입됨), 색인·비트맵 훑기는 예상 결과 행.
- Nested Loop 안쪽과 SubPlan은 바깥 예상 행만큼 되풀이, InitPlan과 hashed SubPlan은 한 번, Materialize·Hash 아래는 한 번.
- Limit은 아래가 흘려보내는 동안 그 비율만큼, 정렬·집계를 만나면 끝까지. Merge Join은 한쪽이 끝나면 멈춘다고 본다.
- Append 아래는 갈래마다 필요한 행을 혼자 다 낸다고 본다. 공고마다 build와 `core` 가운데 한쪽에서만 한 줄이 나오는 조회(ADR 0140)를 반씩 읽는다고 세지 않는다.
- `바깥 공고 번호 = ANY(상수 배열)`만 보는 관문(`Result`의 `One-Time Filter`) 아래는 배열 길이까지만 되풀이. build 뒤에 수집된 공고만 `core`에서
  읽는 갈래(ADR 0140)가 이 꼴이다. planner는 관문의 통과율을 1로 보아 바깥 행 수만큼 실행된다고 셈하지만, 실제로는 배열에 든 공고에서만 실행된다.
  바깥에 같은 공고가 거듭 나오면 덜 센다. 투찰 줄에서 바로 찾는 조회 셋(달 칩, 함께 넣은 고객, 내 투찰 확인)이 그렇고, 같은 공고에 넣은 내 사업장 수만큼 덜 센다.

실제 행이 아니라 planner의 셈이다. **셈이 줄었다고 실제가 준 것은 아니다.** 2026-12-17 운영 실측에서 #1013은 셈과 실제가 함께
줄었지만(681ms → 2.6ms), #1011 품목 건수는 셈이 줄었는데 실제는 늘었고(266ms → 398ms), #1014는 셈만 줄고 실제는 그대로였다. 그래서
operation을 고치는 PR은 옛·새 SQL을 운영 인자로 렌더해 운영 DB에서 읽기 전용 `EXPLAIN (ANALYZE, BUFFERS)`로 맞대고(매시 :36~:04),
결과 행 해시가 같은지와 시간·버퍼를 PR 본문에 남긴다. 고칠 후보는 SQL 손질만이 아니라 미리 계산(mart)·캐시(공개 사실 port의 서버 재사용,
ADR 0113 결정 3)·N+1 묶기·도구 교체를 함께 놓고 고른다(사장님 지시 2026-12-16). 운영 실측과의 대조(2026-12-16): 오늘 판은 추정 21만 행, #578의 운영 `EXPLAIN ANALYZE`에서 단골 이력 한
문장이 17.9만 행을 읽었다. 셈 규칙을 바꾸면 모든 숫자가 함께 바뀌므로 `exceeds` 값도 같은 변경에서 맞춘다.

## 4. 동시 1,000명 → 요청 섞임

운영 기록으로는 정할 수 없다(로그 13.5일, 12월 비수기, 계정 4개, 분당 최대 106요청). 그래서 가정을 적고, 첫 성수기(2027년 3월 학기 초) 운영
`request_completed`의 경로별 수·`sqlStatements`로 고친다.

**정의.** 동시 접속 = 지난 5분 안에 요청을 보낸 사람. 시점은 성수기 평일 9~12시(공고 마감·개찰이 몰리는 때)다(성수기 하루 몰림으로 설계하고
일 평균으로 설계하지 않는다).

**가정.**

| 항목 | 값 | 근거 |
|---|---|---|
| web 사용자 | 800명(80%) | 확장은 eaT 화면을 연 사람만 쓴다 |
| 확장 사용자 | 200명(20%) | 같음 |
| web 화면 전환 간격 | 30초 | 목록을 훑고 공고 상세를 여는 속도. 실측 없음 |
| 확장 값 조회 간격 | 60초 | eaT에서 공고 하나를 보고 투찰하는 속도. 실측 없음 |
| 화면마다 공통 호출 | 세션 1 + 내 사업장 1 | web 서버 렌더가 화면마다 부른다(React `cache()`로 요청 안 한 번) |
| 분 단위 몰림 | ×2 | 마감 직전·개찰 직후 |

**화면 섞임과 화면당 호출(공통 둘 제외).**

| 화면 | 비율 | 화면 몫 호출 |
|---|---|---|
| 오늘 판 | 40% | 오늘 판, 조건 칩, 새로 온 공고, 수집 표지 = 4 |
| 공고 상세 | 20% | 공고, 명단, 품목 칸, 사업장마다 값, 결과, 지난 낙찰 점 = 6 |
| 결과·장부 | 15% | 내 장부, 내 지역 다른 공고 = 2 |
| 심화 분석·지역 | 10% | 내 지역 목록, 지역 요약·분포·학교·낙찰 업체 중 셋 = 4 |
| 업체·학교 | 10% | 머리, 투찰·입찰 업체 목록, 내 성적 = 3 |
| 계정·설정 | 5% | 2 |

**셈.**

- web: 800 ÷ 30초 = 26.7 화면/초. 화면당 호출 = 2 + (0.4×4 + 0.2×6 + 0.15×2 + 0.1×4 + 0.1×3 + 0.05×2) = 5.9 → **157 rps**.
- 확장: 200 ÷ 60초 = 3.3 조회/초 × (세션 + 내 사업장 + 값) = 10 rps, 관측 기록 0.7 rps → **11 rps**.
- 평균 **약 170 rps**, 몰림 ×2 → **약 350 rps**. 부하 시험의 통과선은 350 rps를 10분 버티며 등급 p95와 오류율 0.1% 아래를 지키는 것이다.

등급별 몫(평균, 몰림 전): session 약 72 rps(세션·내 사업장·수집 표지), list 약 21 rps, detail 약 27 rps, analysis 약 25 rps, extension 3.3 rps,
write 1 rps 아래, operator 0에 가깝다.

**DB 쪽 거꾸로 셈.** 서버 풀은 10 연결, replica 1이다(`managed-database.ts`). 풀을 50% 이하로 쓰려면 초당 DB 점유가 5 연결·초 아래여야 하고,
170 rps에서 요청당 평균 DB 시간은 약 **30ms**, 몰림 350 rps에서는 약 **15ms**다. 등급 숫자는 session·list가 이 평균을 끌어내리고 analysis가
요청당 100ms 남짓을 쓰는 배분으로 잡았다. 지금의 오늘 판은 요청당 DB 약 0.8초(#578)라 오늘 판 몫 10.7 rps만으로 8.5 연결을 쓴다. 기준 안
(추정 21만 행)이어도 **analysis 등급 숫자만으로는 1,000명을 보장하지 못한다** — 그 확인이 부하 시험의 몫이고, 첫 부하 시험 결과로 analysis 숫자를
다시 정한다.

## 5. 기준을 넘는 operation

1. operation 검사가 위반을 내면 먼저 질의·색인을 고친다(읽기 계획 검사의 waiver 규칙과 같다).
2. 그 변경 안에서 고칠 수 없으면 operation별 issue를 만들고 선언에 `exceeds`(넘는 항목·값, `owner`, `reason`)를 단다. 값은 잰 값을 두 자리로
   올려 적는다. 더 커지면 다시 실패한다.
3. 고치면 `exceeds`를 지운다. 남기면 검사가 낡은 허용으로 실패한다.

2026-12-16 첫 측정에서 넘은 것:

| operation | 등급 | 추정 읽는 행 | issue | 고칠 방향 |
|---|---|---|---|---|
| listMyAuctionLedgerArrivals(#1360에서 지움) | list | 204만 → 3 | #1010(고침) | 보낸 build 존재 확인 EXISTS가 회차 요약 순차 훑기였다. PK 순서 스칼라 부분질의로 한 칸만 읽는다 |
| findAnalysisConditionOptions | detail | 130만 → 품목 112만 | #1011 | 2026-12-23 판 셋(지역·품목·기관)으로 나눴다. 지역 8만·기관 14만은 예산 안이고 `exceeds`는 품목 선택지(`findAnalysisItemOptions`, 다리표 한 번 순차 훑기)에만 120만으로 남는다. 회차 요약의 품목 배열 열은 운영 재측정 조건이 차면 한다(#1011 결정 댓글). 2026-12-24 `include=item-reading` 요청은 고른 회차마다 품목을 색인으로 찾아 31만을 읽는다(#1291). 보내지 않은 요청은 112만 그대로라 `exceeds`도 그대로 둔다 |
| countMyFilterCombinations | list | 69만 → 1,442 | #1013(고침) | 공고마다 자기 지역을 PK로 읽어 매칭 집합과 배열 겹침으로 본다(목록·칩·미리보기 공통 조각) |
| getNationalAreas | list | 43만 → 4천 | #1012(고침) | 시도 도형 매핑 부분질의를 CTE로 한 번 모아 붙임 |
| getBusinessAuctionLedger · getMyAuctionLedger · listMyAreaAwards | analysis | 28만 → 384만, 44만 → 156만, 20만 → 230만 | #1363 | 2026-12-24 회차 요약을 공고마다 찾는 꼴로 바꾸자(ADR 0140) planner가 공고 수를 1건으로 낮춰 보지 않게 되어 드러났다. 큰 몫은 공고마다 단독입찰 처리 방법을 찾는 읽기이고, 이것을 빼면 셋 다 상한 안이다(93만, 51만, 89만). `getMyAuctionLedger`는 이 읽기를 붙이면서 공고 예상이 3,483건에서 32,427건으로 부푼 몫이 가장 크다. `listMyAreaAwards`는 전에 planner가 고른 지역과 관계없이 기간 안 회차의 10%만 남는다고 보던 것이, 고른 지역 수에 비례해 셈하도록 바뀐 몫이 있다. 회차 요약에 그 코드를 함께 싣는다 |
| getMyBidBoard | analysis | 88만 → 114만 | #1667 | 2027-01-01 검사 자료에 열린 공고와 K2 값 목록을 넣자 값을 정하는 SQL이 처음으로 재어졌다(#1594). 큰 몫은 전부터 있던 아침 갱신과 맞춤 시장의 읽기 83만이다. 투찰을 이어 붙이는 자리에 개찰 시각을 넣어 월별 분할을 하나만 읽는다 |
| previewRegionCoverage | list | 39만 → 655 | #1014(고침) | 과거 창을 지역 회차 mart의 마감 시각 열로 센다. 배포 직후용 core 갈래가 한 문장에 남아 있으면 쓰지 않는 갈래의 행까지 추정에 잡혀 시각에 따라 상한 위아래로 흔들렸다 |

SQL 수는 모두 등급 안이었다(가장 많은 것: 운영자 업체 장부 29, 내 장부 14, 복기 13). 운영 p95로 3초를 넘던 복기·하한 투찰은 operator 등급이라 행
기준 안이고, 오늘 판·장부·지역 분석은 analysis 등급 안이다 — 이들의 느림은 행 수보다 cold 읽기와 서버 계산(#578)의 몫이라 부하 시험으로 본다.

**대표 요청은 화면이 보내는 가장 무거운 꼴이다.** `apps/server/fixtures/read-plan/operation-samples.ts`의 표본이 화면보다 가벼우면 검사가 넘는 것을
놓친다. 넣을 공고(`getMyBidBoard`)는 `{}`로 재서 통과했지만 화면 꼴(`areaBasis=business`, 사업장 값 칸)로 재니 SQL 43개였다(2026-12-17, #1046) —
사업장 값 결정이 업체마다 값 표와 맞춤 시장을 따로 읽는 N+1이었다. 업체 묶음을 한 문장씩 읽게 고친 뒤 두 화면 꼴을 합친 표본에서 19개다.
화면이 `include`·조건을 더하면 표본도 같은 변경에서 그 꼴로 바꾼다. 기간(`period`)처럼 기본값이 가장 넓은 인자는 비워 둔다.

## 6. 로컬에서 돌리기

```powershell
pnpm --dir apps/server exec bun test src/testing/read-plan.integration.test.ts -t "operation마다"
```

`OPERATION_VERBOSE`에 operationId 정규식을 주면 문장마다 추정 행을 찍고, `OPERATION_PLAN_DUMP`에 폴더를 주면 그 계획 JSON을 남긴다.

## 7. 부하 시험 하네스

지연(p95)과 오류율은 PR 검사가 보지 않는다. 부하 시험이 4절 모형대로 서버 API를 두드려 잰다. 조각은 셋이다.

| 조각 | 파일 | 하는 일 |
|---|---|---|
| 모형 | `tools/load/mix.mjs` | 화면 섞임·화면당 operation·도착률(4절의 셈) |
| 계획 | `apps/server/fixtures/load/load-plan.ts` | 일회용 DB에 합성 계정 N개(세션·사업장 1~10곳·이용권·관심 지역)를 심고, 계정마다 요청 경로(contracts `buildPath`)·서명된 세션 쿠키·등급 p95를 `plan.json`으로 쓴다 |
| 부하 | `tools/load/operation-mix.k6.js` | `constant-arrival-rate`로 web 화면·확장 조회를 보내고 operation마다 p95를 등급과 맞대 `load-summary.json`을 남긴다 |

운영 DB와 운영 도메인에는 붙지 않는다(두 스크립트가 주소를 보고 거부한다).

**이 PC에서 하네스 확인.** `apps/server/fixtures/load/hold-synthetic-database.ts`가 읽기 계획 검사와 같은 합성 DB(1/100 자료)를 띄운다.
그 위의 지연은 운영 크기가 아니므로 하네스가 도는지와 상대 순서만 본다. 무거운 일 잠금(`F:/eatbid-local/heavy-lock`) 아래에서 돈다.

**로컬 k3d 회차(사람이 누름).** Argo WorkflowTemplate `eatbid-load-test`(`infra/load/load-test.yaml`)를 이 PC의 k3d에 세워 한 회차를
돈다. 운영 클러스터에는 넣지 않는다(ADR 0125 결정 5).

```powershell
pnpm workflow:load-test -- --scale 2 --duration 10m --accounts 1000
```

- 사장님이 PC를 쓰지 않는 시간에, 사람이 터미널에서 직접 누른다. 터미널이 아니면 시작하지 않는다(예약 없음).
- 무거운 일 잠금(`F:/eatbid-local/heavy-lock`, `--lock`으로 바꿈)이 잡혀 있으면 시작하지 않는다.
- 하는 일: k3d 클러스터 `eatbid-load` → argo-smoke와 같은 준비(운영과 같은 Argo chart·overlay·역할·마이그레이션·권한) → 서버·prepare 이미지
  빌드 → 회차 제출(prepare: 합성 자료·계정·계획 → server daemon → k6와 운영 템플릿의 history-marts 동시 → report) → 결과를
  `.load-results/<회차>.json`에 쓰고 클러스터를 지운다(`--keep`이면 남김). 수집 부하의 계산 version은 렌더한 `eatbid-dataplane` 기본값을 넘긴다.
- 언제: 큰 배포 전, 성수기 앞(2월 말·8월 말), 등급 숫자를 바꿀 때.
- 첫 회차(2026-12-17 0시, 하네스 확인): 배수 0.3·2분·계정 200·합성 자료, history-marts 동시. 요청 6,188개, 51.5 rps, 실패 0,
  측정 operation 25개 모두 등급 p95 안. 운영 크기 판정은 아니다.
- 남은 일: 운영 크기 표본(R2 매시 백업 복원)을 채우는 단계. 지금 회차는 합성 1/100 자료(`data=synthetic`)다. 복원본은 사람이 미리 채운 DB에
  `data=restored`로 돌리는 길을 열어 두었다.

**첫 하네스 실행(2026-12-16, 이 PC, 합성 1/100 자료, 계정 200, 모형의 0.5배 = 약 85 rps, 2분).** 요청 10,177개, 실패 0. 등급 p95를 넘은
것은 session 셋(세션 197ms·내 사업장 260ms·수집 표지 166ms, 기준 100ms)과 list 둘(조건 칩 449ms·새로 온 공고 432ms, 기준 300ms)이다.
analysis·detail·extension은 모두 기준 안이었다(오늘 판 496ms, 공고 결과 528ms). 가벼운 조회가 넘은 것은 쿼리 자체가 아니라 화면 하나가 한꺼번에
보내는 호출들이 서버 풀 10 연결을 무거운 조회와 나눠 기다린 몫으로 읽는다 — 같은 기계에서 DB·서버·k6가 CPU를 나눠 숫자는 운영 크기 판정이 아니다.
운영 크기 판정에서도 같은 모양이면 풀 크기(`max: 10`)와 세션 조회(쿠키 사본 없이 매번 DB)를 먼저 본다.

**operation 하나를 운영 규모 자료로 잰 기록.** 하네스는 합성 1/100 자료라, 본문이 큰 operation은 자료를 따로 채워 재고 원시 출력을 `docs/evidence/operations`에 남긴다.

| operation | 등급 | 가장 무거운 요청의 p95 | 기록 |
|---|---|---|---|
| getOpeningDay, getMyOpeningDay, listOpeningDays, listMyOpeningDays | analysis | 902ms(4,131건, 원본 2,982KB), 1,508~2,724ms(4,452줄), 113ms, 49ms | [2026-12-24 개찰 하루](../evidence/operations/2026-12-24-opening-day-response-size-and-time.md) |
| 홈 첫 접속이 부르는 여섯(getMyHome, getMyWinnerRanking, getIntakeRegionCounts, listIntakeFeed, getIntakeStatus, listMyBusinesses) | session, list, analysis | 함께 불렀을 때 2,498ms(build 뒤에 수집한 공고 1만 건), 2,555ms(2만 건), 3,986ms(4만 건) | [2026-12-24 회차 요약 합쳐 읽기](../evidence/operations/2026-12-24-round-summary-merge-read-time.md) |
