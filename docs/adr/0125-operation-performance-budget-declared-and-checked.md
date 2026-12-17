# 0125 — 공개 operation마다 성능 기준을 계약 옆에 선언하고, PR은 SQL 수·읽는 행을, 정기 부하 시험은 지연을 지킨다

- Status: Proposed
- Date: 2026-12-16
- Supersedes: 없음. [ADR 0084](0084-small-transactions-and-database-owned-locks.md) 결정 4(읽기 계획 검사)를 operation 단위로 넓히고,
  [ADR 0113](0113-read-latency-caching-by-layer.md) 결정 9가 미룬 "측정 보강" 중 요청당 SQL 수를 맡는다.
- 관련 작업: [#1006](https://github.com/Lamyzm/eat-bid-service/issues/1006)(이 결정과 구현), #375(읽기 계획 검사), #578(조회 느림 실측),
  #644(부하 시험 조각, ADR 0115), #356(`pg_stat_statements`)
- 관련 결정: [ADR 0042](0042-legacy-ledger-retirement-and-changed-scope-checks.md)(예외 ledger 없음),
  [ADR 0109](0109-api-time-budget-inner-shorter.md)(시간 예산 순서), [ADR 0115](0115-auction-event-drives-collection-and-values.md) §3(읽기 용량 모형)
- 승인: 아직 없음. 목표(동시 1,000명, 기준을 자동으로 지킴)는 사장님 요청(2026-12-16)이고, 등급 숫자와 부하 시험을 도는 곳은 총괄 검토 대상이다.

## Context

사장님 목표는 동시 접속 1,000명이다. 수집·replay·mart 재생성이 도는 시간과 사용자 첨두가 겹쳐도 버텨야 하고, 그 확인을 매번 손으로
하지 않아야 한다. 조사(2026-12-16, #1006 본문과 공유 노트 `perf-budget/survey.md`)에서 확인한 사실은 이렇다.

1. 공개 operation 122개 중 어느 것도 성능 기준을 갖지 않는다. 시간 예산은 web의 `requestBudget`(서버 렌더 3초, 무거운 개인 조회 15초,
   브라우저 8초)과 DB `statement_timeout` 16초뿐이고, 둘 다 "끊는 시점"이지 "지켜야 할 기준"이 아니다.
2. 읽기 계획 검사(#375)는 reader 하나씩 `EXPLAIN`한다. 오늘 판처럼 한 요청이 port 12~14개를 부르는 operation의 합(문장 수, 읽는 행)은
   아무도 재지 않는다. N+1(사업장 10곳 × reader)이 생겨도 계획 모양은 깨끗해 통과한다. 색인을 타되 200만 행을 읽는 계획도 통과한다.
3. 운영에는 질의별 통계가 없다(`pg_stat_statements` 미설치, #356 열림). 서버 로그는 경로별 시간만 있고 SQL 수가 없다. 로그 보존이
   13.5일이라 성수기 기록이 없고, 지금 사용자는 계정 4개(분당 최대 106요청)다. 운영 기록으로 1,000명을 판단할 수 없다.
4. 서버 p95가 3초를 넘는 operation이 다섯이다(복기 7.8초, 하한 투찰 7.3초, 지역 분석 4.0초, 오늘 판 3.1초, 장부 최대 15초).
5. 수집 쪽 부하는 시간대가 정해져 있다. history-marts(07·12·16·20시 :40)에 디스크 읽기·쓰기가 두 배가 되고, 평일 오전 첨두와 겹치는
   것은 12:40 mart 재생성, poll-results(9~12시 5분마다), poll-open(10분마다)이다. DB CPU는 어느 시간대든 p95 2코어 아래다.

지연은 기계·캐시 상태에 따라 흔들려 PR마다 재면 거짓 실패가 난다. 반면 "요청 하나가 몇 문장을 보내는가"와 "운영 통계 아래에서
planner가 몇 행을 읽는다고 보는가"는 같은 코드·같은 통계에서 결정적이다. 그래서 기준을 둘로 나눠 지키는 곳을 다르게 둔다.

## Decision

1. **기준은 operation 계약 옆에 선언한다.** `packages/contracts/src/operations/operation-budgets.ts`가 등급표(`operationBudgetTiers`)와
   operationId → 등급 선언(`operationBudgets`)을 소유한다. operation 정의(`defineOperation`) 자체에는 넣지 않는다 — 122개 정의 파일을
   한꺼번에 바꾸면 병렬 세션과 겹치고, 기준은 wire 모양이 아니라 그 operation의 서비스 수준이라 같은 package의 옆 파일이 맞다(AGENTS 19의
   "operation이 소유"를 넘지 않는다). `src/api/`는 Zod에서 추론한 wire 타입만 두는 자리라(ADR 0042 의미 값 검사) 그 밖의
   `src/operations/`에 둔다. 등급 숫자는 web·서버·부하 시험이 같은 표를 읽는다.
   - registry의 operation에 선언이 없거나, 선언에 registry에 없는 id가 있으면 contracts 시험이 실패한다. **기준 없는 새 operation은
     CI를 지나지 못한다.**
   - 등급 기준을 넘는 operation은 같은 선언 안에서 operation 하나의 `exceeds`(넘는 항목·값, 고칠 issue `owner`, 이유)를 둔다. 별도 예외 목록 파일을
     만들지 않는다(ADR 0042). 넘지 않는데 `exceeds`가 남으면 PR 검사가 실패한다(낡은 허용). 그래서 허용은 늘 지금 넘는 것과 같은 집합이다.
2. **등급과 숫자.** 숫자는 아래 6의 용량 모형에서 거꾸로 셈한 값이다.

   | 등급 | 뜻 | p95 서버 지연 | 요청당 SQL ≤ | 추정 읽는 행 ≤ | 캐시 |
   |---|---|---|---|---|---|
   | `probe` | health | 50ms | 1 | 10 | 없음 |
   | `session` | 세션·내 계정 상태·작은 설정 | 100ms | 4 | 5천 | `private, no-store` |
   | `list` | 화면 한 장의 목록·건수(색인·mart) | 300ms | 8 | 10만 | `private, no-store`, 공개 사실 port는 서버 재사용 가능 |
   | `detail` | 공고·학교·업체 상세 칸 | 500ms | 12 | 20만 | 〃 |
   | `extension` | 확장이 eaT 화면 옆에서 부르는 값 | 500ms | 15 | 20만 | `private, no-store` |
   | `analysis` | 사업장별 계산·장부·지역 분석 | 1,500ms | 25 | 100만 | `private, no-store`, 응답 단위 재사용 금지(0113 결정 3) |
   | `write` | 명령(POST·PUT·DELETE) | 300ms | 10 | 1만 | `private, no-store` |
   | `operator` | 운영자 전용(사람 몇 명) | 3,000ms | 40 | 500만 | `private, no-store` |

   - "추정 읽는 행"은 운영 통계를 주입한 DB에서 그 요청의 모든 문장 계획을 합한 값이다. 순차 훑기는 표 전체 행, 색인·비트맵 훑기는
     planner 예상 행에 바깥 루프 예상 횟수를 곱한다. 실제 행이 아니라 planner의 셈이며, 판정 열쇠를 운영과 같게 두는 것이 목적이다.
   - p95는 warm 서버 시간이다(브라우저 시간은 Cloudflare 바닥 0.35~0.44초가 더 붙는다, #578). web 예산(3초·15초)보다 늘 짧다.
   - 캐시 열은 ADR 0113을 그대로 옮긴 선언이다. 이 ADR은 캐시 정책을 바꾸지 않는다.
3. **PR마다(가벼움): SQL 수와 추정 읽는 행.** 읽기 계획 검사가 쓰는 합성 DB(운영 1/100 자료 + 운영 통계 + 운영 planner 설정)에서
   실제 서버(`createApp`)를 띄우고, operation마다 대표 요청 하나를 실제 HTTP로 보낸다. 서버 연결이 보낸 문장을 요청별로 모아 수를
   세고, 각 문장을 `EXPLAIN`해 읽는 행을 합한다. 기준과 `exceeds`를 맞대 넘으면 실패, 낡은 허용이면 실패, 대표 요청이 없는 읽기 operation이면 실패한다.
   - reader 단위 판정(모양 넷, `@plan-waiver`)은 그대로 둔다. 이 검사는 그 위에 operation 합을 더한다.
   - 쓰기 operation은 첫 구현에서 선언만 강제하고 측정은 뒤따르는 변경이 붙인다(쓰기는 순서와 상태가 있어 대표 요청 설계가 따로 필요하다).
     GET이면서 쓰는 operation(화면 장부 `bid_display_record`, 업체 검색 사용량)은 읽기로 재며 쓰는 문장도 센다.
4. **운영도 같은 숫자를 남긴다.** 서버 `request_completed` 로그에 요청이 보낸 SQL 문장 수(`sqlStatements`)를 싣는다. drizzle의
   `logQuery`가 호출자 async 문맥 안에서 동기로 불리므로 요청 문맥(AsyncLocalStorage)으로 셀 수 있다. PR 검사의 숫자와 운영 숫자가 같은
   정의라, 운영에서 어긋나면 대표 요청이 실제 사용과 다르다는 신호다. SQL 본문과 인자는 남기지 않는다(개인정보, ADR 0046).
5. **정기(무거움): 지연은 부하 시험이 지킨다.** k6 시나리오(`tools/load/`)가 아래 6의 요청 섞임으로 서버 API를 두드리고, 그동안 수집 쪽
   부하(mart 재생성과 수집 재생)를 함께 건다. operation별 p95·오류율을 등급 기준과 맞대 보고한다.
   - 실행은 Argo WorkflowTemplate `eatbid-load-test` 하나다(AGENTS 9). 수집 부하는 운영과 같은 `eatbid-dataplane` 템플릿의
     `history-marts`를 그대로 부른다. Kubernetes CronJob이나 별도 스케줄러를 두지 않는다.
   - **운영 클러스터에는 넣지 않는다.** 템플릿은 `infra/load/`에 두고 로컬 부하 overlay(`infra/envs/load`, smoke overlay 상속)만 포함한다.
     운영 overlay 렌더에 없음을 infra 시험이 지킨다. 운영과 같은 호스트에서 돌면 운영 사용자와 CPU·디스크를 나누므로, 별도 기기가 생기기 전에는
     이 PC의 로컬 k3d에서 **사람이 직접** `pnpm workflow:load-test`로 돌린다(사장님 결정 2026-12-16 "추천대로"). 예약을 걸지 않는다 — 사장님이
     PC를 쓰는 시간을 피해야 하기 때문이다. 무거운 일 잠금 아래에서만 돈다. 별도 기기가 생기면 같은 템플릿을 그 클러스터 overlay로 옮기고
     그때 CronWorkflow를 단다.
   - DB는 일회용이다. 운영 크기 표본은 R2 매시 백업의 최신 덤프를 복원한 뒤 `app` 사용자 자료를 지우고 합성 계정 1,000개(사업장 계정당
     1~10곳)를 심는다. 운영 DB에는 붙지 않는다.
   - 결과(요약 JSON과 기준 대조표)는 workflow 출력으로 남기고, 넘은 operation은 operation별 issue로 옮긴다. 결과가 기준을 넘었다고 배포를
     막지는 않는다 — 부하 시험은 판정자가 아니라 경보다(병합 판정은 CI 하나, ADR 0050).
6. **"동시 1,000명"은 성수기 평일 오전의 요청 섞임으로 바꾼다.** 동시 접속은 "지난 5분 안에 요청을 보낸 사람"으로 정의한다. 근거가 운영에
   없으므로(Context 3) 가정을 적고, 부하 시험과 운영 `sqlStatements`·경로별 수로 고친다. 모형과 셈은
   [`docs/operations/operation-budget.md`](../operations/operation-budget.md)가 소유한다. 요지는 이렇다.
   - web 80%(800명)는 30초마다 화면을 바꾸고, 화면 하나가 세션·내 사업장 두 번과 화면 몫 API를 부른다. 확장 20%(200명)는 60초마다 공고 하나의 값을 묻는다.
   - 평균 약 170 rps, 분 단위 몰림 ×2로 **약 350 rps를 10분 버티는 것**이 부하 시험의 통과선이다.
   - 서버 풀 10 연결을 50% 이하로 쓰려면 요청당 평균 DB 시간이 약 15ms여야 한다. 등급 숫자(2)의 SQL 수·읽는 행 상한은 이 평균을 넘지 않게 잡았다.
     지금의 오늘 판(요청당 DB 약 0.8초, #578)은 1,000명에서 풀을 혼자 다 쓴다 — 첫 결과의 고칠 목록 맨 위다.

## Consequences

- 새 operation을 만드는 사람은 등급 하나를 고르는 한 줄을 더 쓴다. 등급을 넘는 operation은 넘는 값과 고칠 issue를 적어야 들어온다.
- 기준을 넘는 지금의 operation들이 `exceeds`로 드러난다. 그 목록이 곧 고칠 목록이며, 고치면 허용이 낡아 검사가 지우기를 강제한다.
- 서버 시험 한 조각이 operation 수만큼 요청을 더 보낸다. 같은 DB를 읽기 계획 검사와 함께 써서 컨테이너·채우기 시간은 늘지 않는다.
- 운영 로그 줄마다 정수 필드 하나가 늘어난다.
- 부하 시험은 별도 기기가 생기기 전까지 사람이 로컬 k3d에서 돈다. 자동 예약이 아니라서 사람이 잊으면 돌지 않는다 — 큰 배포 전과 성수기
  앞(2월 말·8월 말)에 돌리는 것을 운영 문서(`docs/operations/operation-budget.md`)에 적었다. 별도 기기·#644·환경 계획이 이 빈틈을 닫는다.
- 등급 숫자는 성수기 실측 전의 가정이다. 첫 성수기(2027년 3월 학기 초) 운영 로그와 부하 시험으로 다시 맞춘다.

## Rejected alternatives

- **PR마다 지연을 잰다.** CI 기계·캐시 상태에 따라 흔들려 거짓 실패와 무시 습관을 만든다. 지연은 부하 시험, 결정적인 양(SQL 수·계획)은 PR로 나눴다.
- **operation 정의(`defineOperation`)에 기준 필드를 넣는다.** 타입으로 빠짐을 막을 수 있지만 122개 정의 파일을 한 번에 바꿔 병렬 작업과 겹치고,
  wire 계약(Zod)과 서비스 수준을 한 객체에 섞는다. 옆 파일 + 시험으로 같은 보장을 얻는다.
- **서버 쪽(`apps/server`)에 기준을 둔다.** 부하 시험과 web 예산도 같은 숫자를 읽어야 하는데, 서버 내부를 다른 배포 단위가 import하게 된다.
- **운영에 부하 시험을 건다 / 운영 DB 복제본에 건다.** 운영 사용자와 같은 호스트의 CPU·디스크를 나누고, 사고가 나면 사용자가 본다.
- **`pg_stat_statements`가 생길 때까지 기다린다.** 운영 통계는 고칠 곳을 가리는 데 쓰고(#356), 들어오기 전에 막는 일은 CI가 해야 한다.
- **Redis 등 공유 캐시로 1,000명을 맞춘다.** 측정된 병목 없이 새 인프라를 들이지 않는다(AGENTS 11). 처방은 색인·mart·공개 사실 port 재사용이 먼저다.
