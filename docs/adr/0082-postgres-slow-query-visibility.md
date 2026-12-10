# 0082 — 운영 PostgreSQL의 느린 질의를 사람이 EXPLAIN하지 않아도 남기고 알린다

- Status: Accepted
- Date: 2026-12-08
- Supersedes: 없음. runtime-and-deployment §8.2의 "slow query" 최소 필드를 처음 채운다
- 관련 작업: #346, #338(잠금 대기 진단), [ADR 0046](0046-telemetry-wire-correlation-and-alert-origin.md)(알림은 기대에서 난다),
  [ADR 0054](0054-violation-ledger-and-renotification.md)(위반 원장과 재알림)

## Context

2026-12-08 결과·성적 화면이 장부 조회 32초 때문에 열리지 않았다. 사용자가 먼저 알았다. 원인은 `core.auction_revision`에
회차로 시작하는 색인이 없는 것이었다(#338). 이 원인은 사람이 운영 DB에서 손으로 `EXPLAIN`을 돌려서야 나왔다.

운영 postgres(`infra/base/app.yaml`의 단일 Deployment)는 느린 질의를 하나도 남기지 않았다. `pg_stat_statements`도,
`auto_explain`도, `log_min_duration_statement`도 꺼져 있었다. 감시 회차(check-expectations)도 DB가 느린지는 묻지 않았다.
같은 일은 전에도 있었다. 2026-09-19에는 같은 조회가 208ms와 2,990ms를 오갔는데, 캐시 밖 읽기라는 것을 사람이 재서 알았다.

## Decision

1. **postgres가 느린 질의의 계획을 스스로 남긴다.** `shared_preload_libraries=pg_stat_statements,auto_explain`을 켜고 아래
   값을 둔다. 경계 3초는 Web의 가벼운 서버 조회 예산(`requestBudget.serverRead`)과 같다. 무거운 계산 조회는 15초 예산이라 3초에
   바로 죽지는 않지만, 화면이 죽기 전에 알리려고 가벼운 쪽에 맞춘다.

   | 설정 | 값 | 이유 |
   |---|---|---|
   | `log_min_duration_statement` | 3s | 느린 문장이 로그에 남는다 |
   | `auto_explain.log_min_duration` | 3s | 같은 문장의 실행 계획이 남는다 |
   | `auto_explain.log_analyze` | on | 추정이 아니라 실제 행 수를 남긴다 |
   | `auto_explain.log_timing` | off | 공식 문서가 경고하는 큰 비용은 노드마다 시계를 읽는 일이다. 실제 행 수와 버퍼는 남는다 |
   | `auto_explain.log_buffers` | on | 캐시 적중과 디스크 읽기(`shared hit`/`read`)를 가른다. 2026-09-19 꼴의 원인이 여기서 보인다 |
   | `auto_explain.sample_rate` | 1 | 느린 질의는 드물다. 놓치면 다시 손으로 EXPLAIN을 돌려야 한다 |
   | `log_line_prefix` | `%m [%p] %q%u@%d app=%a ` | 느린 줄이 서버 요청인지, 수집이나 백업인지 역할과 application_name으로 가른다 |
   | `log_parameter_max_length`, `auto_explain.log_parameter_max_length` | 0 | 매개변수 값(세션 토큰·이메일이 실릴 수 있다)을 로그에 남기지 않는다 |
   | `pg_stat_statements.track_utility` | off | `ALTER ROLE ... PASSWORD` 같은 utility 문장은 자리표시 없이 글 그대로 모이므로 모으지 않는다 |

   `log_analyze`는 표본이 된 **모든** 문장에 계측을 건다. 느린지 알기 전에 걸어야 해서다. 그래서 비용이 큰 시계 읽기만
   끄고 표본은 다 받는다. 운영 오버헤드가 재어지면 `sample_rate`부터 내린다.

2. **로그는 지금 길로 간다.** postgres는 stderr에 쓰고, fluent-bit DaemonSet이 그것을 OpenObserve `k8s` 스트림에
   보낸다(보존 14일). 새 수집기는 두지 않는다. 계획은 여러 줄이고 지금 fluent-bit는 한 줄을 레코드 하나로 보낸다.
   그래서 계획은 같은 pid의 연속 레코드로 남는다. postgres 컨테이너에만 이어 붙이는 multiline 규칙은 실제 fluent-bit로
   검증한 뒤 따로 더한다. 설정이 틀리면 모든 파드의 로그가 끊기기 때문이다.

3. **`CREATE EXTENSION pg_stat_statements`는 Drizzle 마이그레이션이 선언하고, 운영에서는 superuser bootstrap이 먼저 만든다.**
   이 확장은 신뢰 확장이 아니다. 운영 migrator(NOSUPERUSER)로 만들면 "Must be superuser"로 실패한다(2026-12-08 PostgreSQL
   16.13 실측). 마이그레이션은 `IF NOT EXISTS`로 두어 이미 있으면 건너뛰게 한다. 사람 단계를 빠뜨린 환경에서는 배포가
   권한 오류로 멈춘다. 역할 생성과 같은 규칙이다. 저장소는 superuser 권한을 갖지 않는다. 빠뜨린 것은 조용히 넘기지 않고
   배포 시점에 드러낸다. 시험·로컬처럼 superuser로 마이그레이션하는 환경에서는 마이그레이션이 직접 만든다.

4. **확장 뷰의 PUBLIC 권한을 거두고 진단하는 역할에만 준다.** 확장 뷰는 PUBLIC SELECT가 열린 채 public에 생긴다. 그대로
   두면 API 역할의 readiness 계약("public 표 권한 없음")이 서버를 거부한다. 그러면 확장을 만드는 순간 제품이 멈춘다.
   bootstrap은 생성과 회수를 한 transaction으로 하고, `db-provisioning.sql`이 sync마다 같은 상태를 다시 세운다.

5. **`pg_read_all_stats`를 migrator·dataplane·grafana에 `WITH INHERIT TRUE, SET FALSE`로 준다.** 이 역할이 없으면 남의 세션
   질의는 `<insufficient privilege>`로 가려진다.
   - migrator는 #338 잠금 진단이 막은 세션의 글과 나이를 보는 데 쓴다.
   - dataplane은 감시 probe가 API 역할의 질의를 읽는 데 쓴다.
   - grafana는 패널에 질의 글을 보이는 데 쓴다.

   세 역할은 모두 NOINHERIT이다. 그래서 PostgreSQL 16의 grant별 INHERIT로 권한이 실제로 물려지게 한다. API 역할은 받지
   않는다. `pg_stat_statements`의 질의 글은 상수가 자리표시(`$1`)로 바뀌어 값이 없다. 그러나 같은 기본 역할이 여는
   `pg_stat_activity`는 진행 중 질의를 원문으로 보인다. 세 자격 모두 클러스터 안이나 내부 allowlist 뒤에만 있어 이를 받아들인다.

6. **알림은 기존 감시 회차에 probe 하나로 더한다(ADR 0046 결정 5).**
   - **판정 대상**: `eatbid_api` 질의 가운데 15분 창 평균이 3초 이상인 것을 critical 위반으로 연다. 열린 동안 60분마다
     다시 울린다.
   - **창 계산**: `pg_stat_statements`는 누적값만 준다. 그래서 질의마다 직전 누적값과 판정을
     `monitoring.statement_watch`(질의당 한 행, 덮어씀)에 두고 차이로 창 평균을 얻는다.
   - **해소 조건**: 호출이 없던 창은 직전 판정을 잇는다. 다시 불려 빨라져야 해소된다. 다만 마지막 호출 뒤 24시간 불리지
     않은 질의는 잇지 않는다. 질의 글을 고쳐 배포하면 queryid가 바뀌어 옛 질의는 다시 불리지 않으므로, 잇기만 하면 위반이
     영원히 열린다. 그래서 표에 마지막 호출 회차 시각(`called_at`)을 둔다. 대가로 하루보다 드물게 불리는 느린 질의는
     하루 뒤 해소됐다가 다음 호출에 다시 열린다.
   - **권한 사전검사**: 감시 역할에 `pg_read_all_stats`가 없으면 남의 행의 queryid가 오류 없이 비어 0건으로 보인다. 그래서
     먼저 권한을 묻고 없으면 검사 실패(`slow-statement:check-failed`)로 올린다.
   - **보지 않는 것**: dataplane·백업의 일괄 질의는 원래 길어서 알림으로 올리지 않는다. 로그와 대시보드에는 남는다.

7. **Grafana에 `eatbid DB 느린 질의` 대시보드를 둔다.** 다음 다섯을 `eatbid_grafana`로 읽는다.
   - 감시가 판정한 느린 질의
   - 한 번이라도 3초를 넘은 질의(역할별, 캐시 적중률 포함)
   - 총 실행 시간 상위
   - 통계 시작 시각
   - 판정이 마지막으로 갱신된 시각

## Consequences

- 이 변경을 처음 반영하는 동기화에서 postgres가 재시작한다(Recreate). 라이브러리는 서버 시작 때만 실린다. 재시작 뒤에는
  `shared_buffers`가 비어 있어 한동안 캐시 밖 읽기가 늘고, 이 기대가 그 사이에 울릴 수 있다.
- 같은 재시작에 DB 메모리 증설을 함께 싣는다(#578): `shared_buffers` 2GB→6GB(VM 23.5GiB의 25%), `effective_cache_size`
  6GB→14GB, postgres 파드 `requests.memory` 3Gi→8Gi. 재시작을 두 번 하지 않으려는 묶음이며 근거는 `infra/base/app.yaml`
  주석과 #578 실측(올해 투찰 표 9.5GB, 캐시 밖 읽기 7~28배)이다. 요청을 더 올리지 못하는 까닭은 학습 Workflow(요청 8Gi)와
  일괄 단계가 같은 노드에 함께 올라가야 해서다. Recreate라 새 파드가 자리를 못 잡으면 제품이 멎는다.
- 재시작 위험. 파드 종료 유예는 기본 30초이고 postgres 기본 종료(smart)는 연결이 다 끊길 때까지 기다리므로, 그 안에 끝나지
  않으면 SIGKILL 뒤 crash recovery로 다시 뜬다. 데이터는 잃지 않지만 재시작이 길어진다. 돌던 백업·백필·mart 빌드는 끊기고 다음
  예약에서 다시 돈다. 재시작은 백업(:05~:36)과 mart 빌드를 피하고 학습 Workflow가 돌지 않는 시각에 한다.
- 운영 배포 전에 superuser가 bootstrap SQL을 한 번 실행해야 한다(`infra/product/secret-contract.md`). 마이그레이션이 든
  병합이라 자동 릴리스는 어차피 보류된다(ADR 0091 — 새 extension을 만드는 마이그레이션은 사람에게 간다). 그래서 그 릴리스를
  내는 사람이 이 단계를 함께 한다.
- `monitoring.statement_watch`는 지우지 않는다. 감시 역할에는 monitoring 삭제 권한이 없다. 행 수는 API 질의 종류만큼이고
  `pg_stat_statements.max`(5000)를 넘지 않는다. 배포로 질의 글이 바뀌면 옛 queryid 행이 남지만 커지는 속도는 느리다.
- 로그에 bind 매개변수 값은 남지 않는다. 문장 글에 직접 쓴 리터럴(simple protocol)은 글과 함께 남는다. 제품 서버는
  매개변수를 bind로 보낸다. 재현 EXPLAIN에 값이 필요하면 사람이 고른다. 문장 글과 계획은 내부 전용 OpenObserve에
  14일 보존된다.
- API 연결의 `statement_timeout` 16초로 취소된 질의는 `pg_stat_statements`에도 `auto_explain` 계획에도 남지 않는다(둘 다 끝난
  문장만 기록한다). 그 질의는 `canceling statement due to statement timeout` ERROR 줄로만 보인다. 감시가 이것을 세는 일은
  후속이다.
- `auto_explain.log_analyze`의 계측 비용은 운영에서 재지 않았다. 재시작 전후 같은 시간대의 API 응답 시간과 `pg_stat_statements`
  평균을 비교해 잰다. 늘었으면 `sample_rate`부터 내린다.
- CloudNativePG로 옮기면([ADR 0085](0085-postgres-on-cloudnativepg.md), Proposed) 이 설정은 Cluster의 `postgresql.parameters`와 `shared_preload_libraries`로 옮겨진다.
  판정·알림·대시보드는 그대로 쓴다.

## Rejected alternatives

- **Grafana alerting으로 울린다.** 텔레그램 자격을 Grafana에 하나 더 두게 된다. 위반 원장(ADR 0054)의 재알림·해소·상태
  보고와도 갈라진다. 대시보드는 감시가 아니다(ADR 0046).
- **회차마다 `pg_stat_statements_reset()`으로 창을 만든다.** 대시보드가 쓰는 장기 누적이 15분마다 사라진다. 감시 역할에
  통계를 지우는 권한도 줘야 한다.
- **누적 평균으로 판정한다.** 고친 뒤에도 옛 32초 호출이 평균을 끌어올려 위반이 오래 남는다.
- **`pg_stat_activity`에서 지금 3초 넘게 도는 질의를 찾는다.** 15분마다 한 순간만 보므로 32초짜리 질의도 대부분 놓친다.
- **확장을 `db-provisioning.sql`(superuser Job)에서 만든다.** AGENTS 10이 금지하는 ConfigMap DDL이다.
- **확장을 `monitoring` 스키마에 만들어 public을 피한다.** 빈 DB에서는 그 스키마가 마이그레이션 전에 없다. 그래서
  superuser bootstrap이 마이그레이션보다 앞설 수 없다.
- **OpenObserve 로그 검색으로 울린다.** 감시가 로그 저장소에 묶인다. 판정의 진실이 DB 밖으로 간다.

## 출처

- PostgreSQL 16 문서 F.4 auto_explain — `log_analyze`의 성능 경고, `log_timing`, `log_buffers`, `sample_rate`:
  https://www.postgresql.org/docs/16/auto-explain.html
- PostgreSQL 16 문서 F.32 pg_stat_statements — `shared_preload_libraries` 요구, 누적 의미, `pg_read_all_stats`가 남의 질의
  글을 보이게 함: https://www.postgresql.org/docs/16/pgstatstatements.html
- PostgreSQL 16 문서 F. Additional Supplied Modules — 신뢰 확장 목록(pg_stat_statements는 없음):
  https://www.postgresql.org/docs/16/contrib.html
- PostgreSQL 16 문서 GRANT — 역할 grant의 `INHERIT`·`SET` 선택지: https://www.postgresql.org/docs/16/sql-grant.html
- PostgreSQL 16 문서 20.8 Error Reporting and Logging — `log_min_duration_statement`, `log_line_prefix`:
  https://www.postgresql.org/docs/16/runtime-config-logging.html
