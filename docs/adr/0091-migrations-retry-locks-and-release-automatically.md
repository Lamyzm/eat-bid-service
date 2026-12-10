# 0091 — 마이그레이션은 잠금을 다시 시도하고, 추가만 하는 마이그레이션은 자동으로 릴리스한다

- Status: Accepted
- Date: 2026-12-10
- Supersedes: [ADR 0081](0081-merge-is-release-without-migrations.md) 결정 1의 "직전 릴리스 이후 `packages/db/drizzle/**`가 바뀌었으면
  보류한다"를 대체한다. 이제는 그 SQL을 판정해서 지우기·다시 쓰기·큰 표 훑기·판정할 수 없는 문장이 있을 때만 보류한다. 0081의 나머지
  (태그 경계, dispatch, promote 조건, 보류 issue, 끄는 스위치)는 그대로다. runtime-and-deployment의 "마이그레이션이 든 릴리스는 동기화 시점을
  고르고 미리 돌려 본다"(EAT-316·317) 절차는 사람에게 남는 마이그레이션에만 쓴다.
- 함께 보는 결정: [ADR 0084](0084-small-transactions-and-database-owned-locks.md)(짧은 거래·WAL 백업), [ADR 0085](0085-postgres-on-cloudnativepg.md)(#411),
  ADR 0087(PR #367, 백업·mart 시각 deny sync window)
- 관련 작업: #535

## Context

2026-12-10 사장님 지적: "수집 시간이 계속 CI/CD를 막으면 안 된다." 지금 마이그레이션이 든 병합은 이렇게 나간다.

1. 자동 릴리스가 보류된다(ADR 0081). 그 뒤의 병합도 모두 함께 멈춘다.
2. 사람이 auto-sync를 끈다. 운영 DB에서 migrator 역할로 `BEGIN…ROLLBACK` 시험을 한다. 백업(:05~:36), 과거 기록 mart(07·12·16·20시 :40),
   평일 정시 수집(08~19시)을 피한 빈틈(밤 :37~:59)을 기다렸다가 손으로 동기화한다.

이 절차는 2026-10-07 v0.1.64~66이 세 번 되감긴 사고에서 나왔다. 원인은 둘이다.

- **migration Job은 잠금을 한 번만 시도한다.** 연결의 `lock_timeout`이 5초이고 재시도는 없다. 매시 pg_dump가 모든 표에
  ACCESS SHARE를 약 31분 쥐는 동안 `ALTER TABLE`(ACCESS EXCLUSIVE)이 5초 뒤 55P03으로 실패한다. Drizzle migrator(`drizzle-orm`
  1.0.0-rc.4 `pg-core/async/session.js` `migrate`)는 대기 마이그레이션 전부를 `db.transaction` 하나로 적용하므로 같이 대기하던 것까지
  모두 되감긴다. Job 시한 600초와 `backoffLimit: 1`로는 백업이 끝날 때까지 버티지 못한다.
- **pg_dump가 31분 동안 모든 표를 잡는다.** 이것은 #411(ADR 0085, CloudNativePG 물리 백업)이 없앤다. 이 ADR의 범위 밖이다.

첫째 원인만 없애도 "시간대를 고르는 사람"이 필요 없어진다. 잠금은 기다리면 풀리는데, 지금 Job은 기다리지 않을 뿐이다.

잠금 재시도는 표준 방법이다.

- GitLab `with_lock_retries`는 트랜잭션 마이그레이션 전체를 짧은 `lock_timeout`으로 시도한다. 잠금을 못 얻으면 쉬었다가 다시 한다(최대
  50회, 40분). 근거는 이렇다: 기다리는 ALTER가 잠금 줄에 서면 같은 표의 다른 질의가 모두 그 뒤에 막힌다. 그래서 짧게 여러 번
  시도하는 편이 앱을 덜 막는다.
- strong_migrations `lock_timeout_retries`도 DDL 트랜잭션 안에서 잠금 시간 초과가 나면 마이그레이션 전체를 다시 한다.
  `lock_timeout_retry_delay` 기본은 10초다.
- PostgreSQL `lock_timeout`은 잠금 하나를 얻으려는 시도마다 따로 적용된다. 넘으면 그 문장을 취소한다(SQLSTATE 55P03 `lock_not_available`).

재시도로 시각 문제를 없애면 사람에게 남는 위험은 문장의 모양에서 온다.

- 옛 server가 아직 쓰는 것을 지우거나 이름을 바꾸는 경우: expand–contract의 contract 단계다. wave 1(migration)과 wave 3(server) 사이에
  옛 server가 새 스키마를 본다.
- 잠금을 쥔 채 큰 표 전체를 훑거나 다시 쓰는 경우: 타입 변경, 기존 행 확인 제약, 색인, `SET NOT NULL`, 휘발성 기본값, 대량 갱신이다.
  statement_timeout 5분까지 앱을 막는다.
- 되돌릴 수 없는 데이터 변경: `UPDATE`·`DELETE`·`TRUNCATE`.

2026-12-10 운영 `pg_stat_user_tables`(읽기 전용)로 크기를 쟀다. `mart.open_auction_snapshot`이 5만7천 행·370MB이고, 그보다 작은 표는
가장 큰 것도 3만6천 행·4MB다. 그 사이가 크게 벌어진다. `app`·`monitoring`은 스키마 전체가 그 아래다. 그 위로는 `core.bid_submission_2026`
3,187만 행, `core.auction_revision_code_value` 3,016만 행, `core.auction_revision` 364만 행이 있다.

저장소의 지난 마이그레이션 76개에 아래 판정을 돌렸다(각각 그 앞의 마이그레이션 전부를 직전 릴리스로 두고). 33개가 사람에게 가고 43개가
자동으로 나간다. 사람에게 가는 것은 v0.1.64~66 묶음 넷, 열 삭제, 364만 행 표의 색인, 3천만 행 표의 CHECK 교체, 기존 표의 트리거·함수
교체다. 2026-12-08 이후 들어온 12개 가운데 11개가 자동이다. 남은 하나는 364만 행 `core.auction_revision` 색인이라 사람에게 가는 것이 맞다.

## Decision

1. **migration Job은 잠금을 못 얻으면 되감고 쉬었다가 처음부터 다시 한다.** `packages/db/src/lock-retry.ts`가 소유한다.
   - 다시 하는 것은 SQLSTATE 55P03(감싼 `cause` 사슬 포함)뿐이다. 문법·권한·제약 위반·statement timeout은 기다려도 같은 결과라
     첫 시도에서 그대로 실패한다.
   - 처음부터 다시 해도 안전하다. migrator가 대기분 전부를 한 트랜잭션으로 적용하고 시도할 때마다 journal을 다시 읽기 때문이다.
     실제 PostgreSQL 16 시험(`lock-retry.integration.test.ts`)으로 확인했다. pg_dump처럼 ACCESS SHARE를 쥔 세션이 있는 동안 되감고 기다렸고,
     놓은 뒤 대기 마이그레이션 둘을 한 번만 적용했다. 마감까지 못 얻으면 아무것도 적용하지 않고 실패했다. 잠금이 아닌 오류는 다시
     하지 않았다.
   - 시도당 `lock_timeout`은 2초다(5초에서 줄임). 기다리는 ALTER 뒤에 같은 표의 질의가 줄을 서므로, 한 시도가 화면 읽기를 막는 시간을
     웹 예산 3초 안에 둔다.
   - 쉬는 시간은 30초다. 앱이 막히는 시간(2초)보다 훨씬 길게 쉬어 잠금 줄이 비는 틈을 앱에 돌려준다.
   - 마감은 첫 시도부터 55분이다. 다음 시도를 마감 안에 끝낼 수 없으면 그 전에 멈춘다. 시도 횟수 상한은 120회다. 55분인 이유는 두 가지다.
     백업이 :05에 시작한 직후에 동기화돼도 백업(약 31분)이 끝날 때까지 기다린다. mart 시각에 백업 바로 뒤로 과거 기록 mart 채움(최장
     13~15분 거래, ADR 0084 실측)이 이어져도 :55 언저리까지 기다린다. 그리고 다음 백업(:05)과 다시 겹치기 전에 끝난다. GitLab 기본은 40분이다.
   - **첫 시도가 잠금에 막힌 뒤에는 백업이 끝날 때까지 시도를 미룬다.** 다시 하기 전에 `application_name = 'pg_dump'`인 세션이
     표 잠금을 쥐고 있는지 `pg_stat_activity`·`pg_locks`로 본다. 쥐고 있으면 시도하지 않고 30초 쉰다(`migration_deferred` info). 백업은
     모든 표에 ACCESS SHARE를 31분 내내 쥐므로 그 사이의 시도는 확실히 실패하고, 실패할 시도마다 앱 질의를 2초씩 줄 세울 뿐이다. 첫 시도는
     미루지 않는다. 새 표·새 열만 만드는 마이그레이션은 기존 표의 ACCESS EXCLUSIVE가 필요 없거나 백업과 부딪히지 않아 백업 중에도 바로
     적용된다(실제 PostgreSQL 시험으로 확인). 미루는 시간도 같은 55분 마감에 든다. 이 확인은 보조 신호다. 볼 권한이 없거나 질의가 실패하면
     미루지 않고 시도한다. 판정의 권위는 여전히 `lock_timeout`이다. 운영 백업은 PGAPPNAME을 정하지 않아 pg_dump 기본값 `pg_dump`가
     보이며, 권한 없는 역할도 다른 역할 세션의 `application_name`과 `pg_locks`는 읽을 수 있다(PostgreSQL 16 컨테이너로 확인).
   - 시도마다 JSON 한 줄을 남긴다(`migration_lock_retry` warn, `migration_lock_acquired` info, `migration_lock_retry_exhausted`
     error). 막은 세션은 기존 진단(`migration_lock_timeout`, #338)이 시도마다 남긴다.
   - Job `activeDeadlineSeconds`는 3900초(65분)다. 55분에 마지막 적용(statement_timeout 5분)과 시드·기동 여유를 더했다. Argo CD
     v3.5.1은 `controller.sync.timeout.seconds`가 기본 0(시한 없음)이고 운영 `argocd-cmd-params-cm`에서도 바꾸지 않았다. 그래서 sync는
     이 Job이 끝날 때까지 wave 2·3을 미룬다. sync wave 순서(0 템플릿·postgres → 1 migration → 2 db-provisioning → 3 server·web)는 그대로다.
2. **마이그레이션이 든 병합도 자동 릴리스한다. 단 사람에게 남길 문장을 결정적으로 가른다.** `tools/agent-workflow/migration-safety.mjs`가
   판정을 소유하고, `release-on-merge.mjs`가 직전 릴리스 이후 새로 더한 `migration.sql`을 적용 순서대로, 직전 릴리스까지의 SQL을
   교체 판정용으로 넘긴다. 운영 DB는 읽지 않는다. 같은 커밋은 언제 다시 돌려도 같은 판정이 나온다.
   - SQL은 운영과 같은 PostgreSQL 16 문법의 실제 파서(libpg_query의 npm 배포 `libpg-query` 16.8.3, WASM)로 읽는다. 처음 정규식으로
     짠 판정기는 반증 리뷰에서 `E'\''` 문자열이 문장 경계를 속여 뒤의 `DROP`을 숨기는 것을 비롯한 우회 10가지가 나왔다. AST에서는
     `ALTER TABLE`의 하위 명령을 하나씩 판정하고, 모르는 문장 종류와 모르는 하위 명령은 모두 사람에게 넘긴다(허용 목록). 읽지 못한
     SQL도 사람에게 간다. 우회 사례는 시험(`migration-safety.test.mjs`)으로 고정했다.
   - **자동**: 새 스키마·표(`IF NOT EXISTS` 없이)·타입·시퀀스·view·새 함수·주석, `GRANT`(grant option 없이), 이미 만든 extension의
     `CREATE EXTENSION IF NOT EXISTS`. 이번 묶음에서 새로 만든 표에 대한 것은 제약·색인·트리거·행 넣기까지 자동이다(비어 있다).
     기존 표에 열을 더하는 것도 자동인데, 기본값이 없거나 상수·`now()`·`CURRENT_TIMESTAMP` 계열이어야 하고 기본값 없는 `NOT NULL`은
     안 된다. 큰 표에는 열에 붙은 UNIQUE·PK·CHECK·FK도 안 된다. `NOT VALID` CHECK·FK는 자동이다. 직전 릴리스에 있던 제약을 같은
     이름·같은 종류로 다시 더하는 교체(옛 server는 `on conflict on constraint 이름`으로 부른다)와, view 하나를 지우고 같은 이름으로 다시
     만드는 교체도 자동이다. 작은 표(`app`·`monitoring` 스키마, 이름을 적은 기준 표 11개)에서는 훑는 연산(제약 확인·색인·`SET NOT NULL`)과
     행 넣기도 자동이다.
   - **사람에게**: 열·표·스키마·색인·함수·트리거 지우기, 여러 객체나 `CASCADE`로 지우기, 다시 만들지 않거나 종류가 바뀌는 제약
     지우기, 열 타입 바꾸기, 이름 바꾸기(표·열·시퀀스·함수·enum 값), 파티션 만들기·붙이기·떼기, `UPDATE`·`DELETE`·`TRUNCATE`·`ON CONFLICT
     DO UPDATE`, serial·identity·generated·휘발성 기본값 열, 큰 표(작은 표 목록 밖 전부)의 제약 확인·색인·`SET NOT NULL`, 큰 표를 읽는
     `INSERT … SELECT`, `CREATE TABLE … AS`, 기존 표의 트리거 달기·이미 있는 함수 바꾸기(`CREATE OR REPLACE FUNCTION`), 권한 회수·역할
     부여·행 보안·트리거 켜고 끄기, 새 extension, `CREATE INDEX CONCURRENTLY`(트랜잭션 안에서 못 돈다), `DO` 블록과 판정할 수 없는
     모든 문장, 읽지 못한 SQL, 이미 릴리스된 `migration.sql`을 고치거나 지우거나 옮긴 것.
   - git 경로는 `git -c core.quotePath=false diff --name-status -z`로 읽는다. 줄 단위 출력은 한글 같은 비ASCII 경로를 따옴표로 감싸
     `migration.sql` 판정을 빠뜨린다.
   - 사람에게 간 릴리스는 지금처럼 보류 issue에 쌓인다. 사람은 운영에서 migrator 역할로 `BEGIN…ROLLBACK` 시험을 한 뒤 `workflow:tag`로
     낸다. 이 시험이 "운영 시험 실행 증거"다. 자동으로 나가는 마이그레이션에는 이 증거를 요구하지 않는다. 그 이유는 다음과 같다.
     실패하면 migrator 트랜잭션이 통째로 되감겨 DB는 옛 스키마 그대로다. hook이 실패하면 Argo가 wave 3(server·web)을 적용하지 않아
     옛 server가 계속 돈다. 실패는 sync 실패와 배포 후 확인(ADR 0086)으로 보인다.
   - 작은 표 목록은 실측 날짜와 함께 코드에 둔다. 목록에 없는 표는 크다고 본다. 새로 커진 표를 자동으로 내보내는 것보다 작은 표를
     한 번 더 사람에게 보이는 쪽이 싸다.
3. **배포 후 확인 마감을 마이그레이션 릴리스에서만 늘린다.** `verify-production`은 직전 릴리스 태그 이후 `packages/db/drizzle`이
   바뀌었으면 반영 마감을 25분에서 85분으로 늘린다(Argo polling 3분 + Job 시한 65분 + 롤아웃). 늘리지 않으면 백업과 겹친 정상 반영이
   "배포 후 확인 실패" issue로 남는다.
4. **끄는 스위치를 하나 더 둔다.** 저장소 변수 `EATBID_AUTO_RELEASE_MIGRATIONS=off`면 마이그레이션이 든 병합은 판정과 무관하게
   ADR 0081처럼 보류된다. 재시도 Job은 이 스위치와 무관하게 늘 쓴다. 사람이 손으로 동기화할 때도 재시도가 해롭지 않다.
5. **평일 정시 수집(08~19시) 회피 규칙은 없앤다.** 수집 단계의 거래는 요청·관측 단위로 짧다. 가장 긴 것은 정시 반영 거래 2.7~4.7분이다
   (ADR 0084 진단 표, ADR 0087). 백필·재처리의 40~58분 거래는 ADR 0084 2단계(#392, 묶음 20건당 2.4~4.4초)로 쪼개졌다. 55분 재시도
   안에서 모두 끝난다. dataplane과 server에는 짧은 `lock_timeout`이 없다(2026-12-10 grep). 그래서 재시도하는 ALTER 뒤에 2초 줄을 서도
   수집 쓰기는 실패하지 않고 늦어질 뿐이다. 백업과 mart 시각 회피는 ADR 0087(PR #367)의 deny sync window가 Argo 기능으로 맡는다. 창이
   없어도 재시도가 기다린다.

## Consequences

- 추가만 하는 마이그레이션의 병합→운영 리드 타임이 사람 대기(수 시간~다음 밤)에서 자동 릴리스와 같은 16~19분으로 준다. 백업과
  겹치면 최대 55분이 더해진다.
- 백업이 도는 동안 동기화되면, 대상 표를 읽는 질의가 30초마다 최대 2초씩 잠금 줄에 선다. 백업이 끝날 때까지 반복된다. 이것이 짧은
  시도와 긴 쉬기를 고른 대가다. ADR 0087 창이 들어오면 백업 시각에는 동기화가 시작되지 않아 대부분 사라진다.
- 반영 사이 옛·새가 섞이는 시간이 길어질 수 있다. wave 0의 새 dataplane WorkflowTemplate은 migration보다 먼저 선다. 그래서 재시도로
  기다리는 동안(최대 55분) 새 수집 코드가 옛 스키마 위에서 돈다. 예전에는 사람이 빈틈을 골라 이 시간이 몇 초였다. 새 열에 쓰는
  dataplane 코드는 그 사이 실패하고 다음 예약 회차가 따라잡는다(원본은 R2에 남는다). 마이그레이션을 전제로 짠 dataplane 변경이
  잦아지면 WorkflowTemplate을 wave 1 뒤로 옮기는 것을 검토한다. 이 ADR은 wave 순서를 바꾸지 않는다.
- 마감까지 잠금을 못 얻으면 sync가 실패로 남는다. Argo CD 자동 동기화는 같은 커밋에서 실패한 sync를 다시 시도하지 않는다(`syncPolicy.retry`
  없음). 다음 릴리스나 사람의 동기화가 다시 시도한다. 그 실패는 배포 후 확인 issue와 `migration_lock_retry_exhausted` 로그(막은 세션 포함)로
  보인다.
- 이 ADR을 담은 병합 자체가 자동 릴리스를 부른다. 그 병합 시점에 아직 릴리스되지 않은 추가 전용 마이그레이션(2026-12-10 기준
  `20261209194005_value_check_replay`)이 함께 나간다. 새 migration 이미지가 같은 릴리스에 들어 있어 재시도로 적용된다.
- **ADR 0085(CloudNativePG 연속 WAL 백업, #411)와의 관계**: 0085가 승인되어 운영에서 pg_dump 예약 백업이 없어지면, 결정 1의 백업 대기
  단계(`migrate.ts`의 `deferWhile`과 `backupHoldingLocksSql`)를 걷어 낸다. 그때 기다릴 대상이 사라지기 때문이다. 잠금 재시도 자체는
  그대로 둔다. 잠금 충돌은 백업만의 문제가 아니다(긴 수집 거래, mart 채움, 사람이 연 세션). 걷어 내는 변경은 0085를 운영에 반영한
  PR이나 그 바로 뒤 PR이 맡는다.
- 되돌리기: `EATBID_AUTO_RELEASE_MIGRATIONS=off`로 ADR 0081 동작으로 돌아간다. 재시도 자체를 되돌리려면 `migrationLockRetryPolicy`의
  `maxAttempts`를 1로 두는 PR 하나면 된다.

## Rejected alternatives

- **lock_timeout만 길게(예: 40분) 둔다.** 기다리는 ALTER가 잠금 줄 맨 앞에 서서, 그 표를 읽는 모든 화면·수집 질의가 40분 동안 그 뒤에
  막힌다. GitLab·strong_migrations가 짧은 timeout과 재시도를 권하는 이유다.
- **마이그레이션 전에 `pg_locks`를 보고 비었을 때만 시작한다(재시도 대신).** 본 순간과 ALTER 사이에 새 거래가 끼므로 보장이 없다.
  잠금을 쥐어도 부딪히지 않는 세션까지 막는 것으로 세면 거짓 양성이 난다. 백업 중이라도 새 표만 만드는 마이그레이션은 바로 적용된다
  (#338이 사전 거부를 하지 않은 이유와 같다). 그래서 잠금 확인은 판정이 아니라 결정 1의 보조 신호로만 쓴다. 첫 시도가 실제로 막힌
  뒤에만 쓰고, 대상은 pg_dump 세션 하나로 좁힌다.
- **Argo CD `syncPolicy.retry`로 sync 전체를 다시 한다.** Job이 실패할 때마다 재생성되고 backoff가 Argo 쪽에 있어 시도 기록이 Job 로그에
  남지 않는다. Application은 `deploy/prod`를 따르지 않는 부트스트랩 자산이라 사람이 apply해야 한다. 같은 일을 Job 안에서 하면 저장소와
  시험으로 고정된다.
- **squawk 같은 마이그레이션 linter를 그대로 판정기로 쓴다.** squawk 2.75.0을 지난 마이그레이션에 돌려 확인했다. 자동으로 나가야 할
  최근 마이그레이션(`value_check_replay`·`publication_projecting_checkpoint`·`bid_display_record_supplier`)에도 `ban-drop-constraint`·
  `ban-drop-view`·`constraint-missing-not-valid`·`disallowed-unique-constraint`가 난다. squawk는 표 크기를 모르고, 같은 이름으로 다시
  만드는 교체를 알아보지 못하며, 파일마다 `lock_timeout`을 쓰라고 요구한다(우리는 연결에서 건다). 큰 표 색인에는
  `CREATE INDEX CONCURRENTLY`를 권하는데, 이것은 Drizzle이 대기분 전부를 감싸는 트랜잭션 안에서 돌 수 없다. 사람이 읽는 조언으로는
  쓸모 있지만 자동 릴리스의 결정적 판정으로는 거짓 보류가 너무 많다. 같은 파서(libpg_query) 위에 우리 규칙을 얹었다.
- **SQL을 정규식으로 나눠 판정한다.** 첫 구현이 이랬고 반증 리뷰에서 문자열·달러 인용·따옴표 이름이 문장 경계와 키워드 판정을 속이는
  우회가 나왔다. 운영과 같은 파서를 쓰면 이 부류가 통째로 사라진다.
- **표 크기를 운영 DB에서 읽어 판정한다.** 판정이 GitHub Actions에서 운영 DB에 닿아야 하고, 재실행할 때 답이 바뀐다. 크기 목록을 저장소에
  두고 목록 밖은 크다고 보는 편이 결정적이다.
- **모든 마이그레이션에 expand–contract를 강제하고 contract도 자동으로 낸다.** 지금 마이그레이션 생성기(Drizzle)는 contract를 따로
  만들지 않는다. 지우는 문장은 옛 server가 아직 도는 동안 사고가 된다. 사람에게 남긴다.

## 출처

- GitLab, [Migration Style Guide — Retry mechanism when acquiring database locks](https://docs.gitlab.com/development/migration_style_guide/)
  ("Executes the block for a maximum of 50 times over 40 minutes", 트랜잭션 마이그레이션은 전체를 다시 함)
- ankane, [strong_migrations — Lock Timeout Retries, Checks](https://github.com/ankane/strong_migrations)(위험 연산 목록, DDL 트랜잭션 안의
  잠금 시간 초과는 마이그레이션 전체 재시도)
- PostgreSQL 문서, [19.11 Client Connection Defaults — `lock_timeout`](https://www.postgresql.org/docs/current/runtime-config-client.html)
  ("The time limit applies separately to each lock acquisition attempt")
- [libpg_query](https://github.com/pganalyze/libpg_query)와 npm [`libpg-query`](https://www.npmjs.com/package/libpg-query)(PostgreSQL 서버의
  실제 파서를 떼어 낸 라이브러리, MIT)
- [squawk](https://squawkhq.com/docs/rules)(규칙 목록. 2.75.0을 지난 마이그레이션에 돌려 본 결과는 Rejected alternatives에 적었다)
- Argo CD, [argocd-cmd-params-cm.yaml](https://argo-cd.readthedocs.io/en/stable/operator-manual/argocd-cmd-params-cm-yaml/)
  (`controller.sync.timeout.seconds: "0"` — "0" means no timeout)
