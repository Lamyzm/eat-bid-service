# 0092 — 수집 기대값은 ingest 표 하나가 소유하고, 감시 평가기와 관제 화면이 같은 행을 읽는다

- Status: Accepted
- Date: 2026-12-10
- Supersedes: 없음. 서버 역할이 ingest를 읽지 않는다는 지금의 권한 계약(`infra/base/db-provisioning.sql`)은 결정 6대로 두 릴리스에 걸쳐 바뀐다
- 함께 보는 결정: [ADR 0046](0046-telemetry-wire-correlation-and-alert-origin.md)(경보 경로 하나), [ADR 0054](0054-violation-ledger-and-renotification.md)(위반 원장·재알림),
  [ADR 0055](0055-source-hold-across-scheduled-runs.md)(소스 보류는 표가 소유하는 결정)
- 관련 작업: #536(감시 정리), #549(0건 성공·실제 수집 신선도), #551(이 표)

## Context

감시는 "회차가 돌았나"는 잘 보지만 "회차가 데이터를 냈나"는 보지 못했다. `capture-freshness`는 회차 시작 시각만 보고, 0건으로
'성공'한 회차를 잡는 규칙은 없었다. 방법론(새 프로젝트 가이드 §4-1 원칙 5)은 "run 성공 ≠ 데이터 정상"을 첫날 규칙으로 두고, 신선도를
"아이템이 실제로 나온 회차"로만 잰다.

#549가 그 규칙 둘(R1 0건 성공, R6 실제 수집 신선도)을 평가기에 더했다. 그런데 기준값이 모드마다 다르다(2026-12-10 운영 실측).

- daily-reconcile·backfill·replay는 90일 발행 회차에 0건이 한 번도 없다(최소 123·1,721·782건). 0건 발행은 사고다.
- poll-open은 바뀐 공고만 가져와 0건이 정상이다(14일 19/716, 거의 저녁). poll-results는 절반 넘게 0건이다(223/419).

이 기준값을 읽는 쪽이 둘이 된다. 15분 감시 평가기(Python)와, 다음 작업인 운영자 관제 화면(서버)이다. 값을 코드에 두면 둘 중 하나가
복사하고 복사본은 어긋난다. 방법론 §4-1이 기록한 실패가 바로 이것이다. 관제 도구가 수집 기록 밖에서 숫자를 따로 모아 실제 데이터와
따로 놀았다. #540의 첫 Grafana 보드도 모드별 주기를 SQL VALUES에 따로 적어 같은 함정에 들어갔다가 빠졌다.

## Decision

1. **기대값의 진실 원천은 `ingest.collection_source` 표 하나다.** 행 하나가 (source, mode) 하나의 "정상이면 어떠해야 하나"를 적는다.
   예약 주기, 최소 건수(R1), 실제 수집 신선도 기준과 그 사이 빈 회차 수(R6), 판정 창(서울 시각)이다. `ingest`에 두는 이유는 이것이
   수집 제어의 결정이기 때문이다. `ingest.source_hold`처럼 결정은 표가 소유한다(ADR 0055).
2. **값은 판정 규칙 버전과 근거 문장을 함께 든다.** `rule_version`과 `evidence`(실측 기간·표본)가 필수다. 어떤 숫자로 경보를 냈는지
   재현할 수 있어야 한다(AGENTS 규칙 7). 값을 바꿀 때는 둘 다 바꾼다.
3. **단위는 열 이름이 말한다.** 주기·기준은 분 단위 정수(`*_minutes`)다. `interval`은 서버로 넘어가면 문자열이 되어 단위가 숨는다
   (AGENTS 규칙 15).
4. **행은 마이그레이션 시드로 만든다.** 운영 손 쓰기는 없다. 값을 바꾸는 것도 새 마이그레이션이다. 예약 주기는 CronWorkflow 예약과
   같아야 하며 예약을 바꾸면 이 행도 바꾼다.
5. **판정은 평가기 하나가 한다.** 관제 화면은 이 표(기준)와 `ingest.run`(관측), `monitoring.violation`(판정 결과)을 읽어 보여 줄 뿐
   규칙을 다시 계산해 경보를 내지 않는다. 경보 경로는 여전히 하나다(ADR 0046 결정 6).
6. **서버 역할(`eatbid_api`)이 이 표를 읽는 권한은 두 릴리스로 연다.** 권한 계약은 마이그레이션이 아니라
   `infra/base/db-provisioning.sql`이 소유한다. 서버 readiness는 "API 역할에 `ingest` 권한이 없다"를 probe마다 검사하므로, GRANT가
   옛 서버보다 먼저 닿으면 옛 서버 파드가 준비 아님이 된다. 그래서 먼저 readiness가 허용하는 표 목록(이 표, `ingest.run`,
   `monitoring.violation`, `monitoring.round`의 SELECT만)을 넓힌 서버를 배포한다. 이 readiness는 새 권한이 있어도 없어도 통과한다.
   GRANT는 그 서버가 운영에 다 뜬 뒤의 릴리스에 낸다. 그 사이 관제 조회는 503이다.

   정정(2026-12-10, #574): 처음에는 넓힌 서버와 GRANT를 같은 릴리스에 싣고 "순서가 어느 쪽이든 깨지지 않는다"고 적었다. 틀렸다.
   같은 릴리스에서도 provisioning Job은 sync wave 2, 서버는 wave 3이라 GRANT가 언제나 먼저 닿는다. 그때 떠 있는 파드는 옛 readiness를
   돌리므로 새 서버가 준비될 때까지 API 전체가 준비 아님이 된다. 리뷰가 잡았다. `monitoring.round`는 관제 보드가 평가기의 마지막
   회차 시각을 싣기 위해 더했다(평가기가 멈추면 원장은 마지막 상태로 굳는다).

   추가(2026-12-24, [ADR 0140](0140-round-summary-reads-fresh-collections.md) 결정 8): 서버가 build 뒤에 발행한 결과를 찾느라 `ingest.publication`과 `ingest.publication_record`의 필요한 열을
   SELECT한다. 순서는 같다. 준비 검사가 두 표를 허용하는 서버(#1348)를 먼저 내고 GRANT는 그다음 릴리스에 낸다.

## Consequences

- R1·R6 기준을 바꾸는 일은 이 표의 마이그레이션 하나다. 평가기 코드와 관제 화면은 그대로다.
- 방법론의 다른 기록 칸(`last_success_at`·`consecutive_failures` 같은 계산 가능한 값)은 이 표에 두지 않는다. `ingest.run`에서
  파생하고, 저장하면 두 벌이 된다. `heartbeat_at`(R7)·칸별 채움 수(R3)는 관측이라 run 쪽 기록에 더해야 하며 이 결정의 범위 밖이다.
- `eatbid_grafana`는 이 표를 읽지 못한다. 사람용 수집 관제의 정본은 운영자 화면이고, Grafana는 기계용·업무 숫자다(방법론 §6).
