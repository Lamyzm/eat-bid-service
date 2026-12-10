# 0110 — eaT 호출 자리는 Argo semaphore가 아니라 DB 연결이 쥔다

- Status: Proposed
- Date: 2026-12-10
- Supersedes: 없음(Proposed). 채택되면 [ADR 0084](0084-small-transactions-and-database-owned-locks.md) 결정 2의 마지막 항목
  "외부 소스 호출 한도(source semaphore)는 Argo에 남긴다"를 대체한다. 결정 2의 나머지(mart·기준정보 mutex → advisory lock)는
  [PR #395](https://github.com/Lamyzm/eat-bid-service/pull/395)(열림)가 옮기는 중이며 이 ADR은 그 자물쇠 등록부(`database_locks.py`)에 기댄다.
- 관련 작업: [#572](https://github.com/Lamyzm/eat-bid-service/issues/572)(가이드 대조 C),
  [장부 C1.2·C1.9·C4.4·C12.3](../governance/guide-audit/crawler.md)
- 승인: 추천안 채택(사장님 2026-12-11). 후보 A(지금의 Argo semaphore와 10분 풀기 예약)를 유지하고 이 ADR은 Proposed로 둔다.
  대조에서 Accepted ADR과 정면으로 부딪힌 규칙의 근거와, 옮긴다면 먼저 풀어야 할
  조건을 남기려고 쓴다. 아래 "채택 전 풀 것"이 모두 풀리기 전에는 채택하지 않는다.

## Context

새 프로젝트 가이드(`코드패턴-크롤러` C1·C12, 2026-12-10)는 "Argo mutex나 semaphore로 소스 동시 실행을 막지 않는다"고
적는다. 근거는 우리 사고다. 파드가 죽은 뒤에도 Argo가 자물쇠를 쥐었고, cron이 `Forbid`라 회차가 만들어지지 않았다.

ADR 0084 결정 2는 같은 사고에서 mutex만 DB advisory lock으로 옮겼고 source semaphore는 Argo에 남겼다. 이유는 둘이다.
semaphore는 DB가 아니라 eaT를 지키는 자물쇠라는 점, 그리고 파드를 띄우기 전에 줄을 세우는 것이 Argo synchronization의
본래 용도라는 점이다. "죽은 보유가 semaphore에서도 생기는지"는 4단계 뒤 감시로 보겠다고 미뤘다.

semaphore 쪽 사고는 이미 기록에 있다.

| 날짜 | 무엇 | 출처 |
| --- | --- | --- |
| 2026-09-10 (EAT-129) | 노드 재부팅·controller 재시작이 capture 파드를 죽이자 죽은 노드가 `eatbid-source-limit` 보유자로 남았다. controller는 `status.synchronization.holding`에서 보유자를 다시 읽어 재시작해도 풀리지 않는다 | collection-runbook "source semaphore 교착" |
| 2026-09-19 | 도는 backfill을 `shutdown: Stop`으로 멈추자 그 workflow가 `eatbid-source-backfill` 자리 넷을 쥔 채 끝났다. 다음 회차가 21시간 대기만 했고 어떤 기대도 울리지 않았다(대기는 실패가 아니다) | [collection-runbook §4.3.2](../operations/collection-runbook.md) |
| 2026-10-16 (로컬 재현) | wait 컨테이너가 결과 보고를 끝내지 못하고 죽으면 Argo v4.0.8은 단계를 Failed·회차를 Running으로 두고 자물쇠를 다시 잡는다. `activeDeadlineSeconds`도 끊지 못한다. 운영의 세 번째 사고(ADR 0069)를 로컬에서 재현한 것이다 | ADR 0069, collection-runbook |

자물쇠를 자원이 아니라 조정자(Argo)가 쥐면 쥔 쪽이 죽어도 조정자는 모른다. ADR 0084의 진단이 semaphore에도 그대로 맞는다.
그래서 10분마다 도는 `eatbid-lock-release` 예약과 그 권한, 감시의 `stuck-lock` 기대, 손 절차가 남아 있다.

semaphore가 지금 하는 일은 셋이다(`infra/base/workflows/semaphore.yaml`).

1. **레인 사이 상호 배제와 상한.** `eatbid-source-live` 1, `-results` 1, `-reconcile` 2, `-backfill` 8, 과도기 `-limit` 1.
   클러스터가 eaT에 동시에 내는 호출의 합을 한곳에서 본다.
2. **파드 입장 줄과 우선순위.** 대기 중인 단계는 파드를 띄우지 않는다. 대기 순서와 workflow `priority`도 semaphore가 지킨다.
3. **수동 제출의 안전장치.** entrypoint를 빠뜨린 제출은 이제 ADR 0084 결정 5의 `entrypoint-required`가 막는다.

DB 자물쇠도 공짜가 아니다. 2번은 DB 자물쇠가 대신하지 못하고, "연결이 끊기면 서버가 놓는다"에는 아래 조건이 붙는다.

## Decision(제안)

1. **레인 사이 상호 배제와 전역 상한은 DB가 쥔다.** 소스를 부르는 단계(discover·capture·capture-reference)는 소스 호출 전에
   레인별 자리를 잡는다.
   - 자물쇠 키는 PR #395의 `database_locks.py` 등록부 한곳에서 배정한다. 같은 `(int4, int4)` 공간의 mart·core 키와
     겹치지 않음을 시험으로 고정한다. 기존 요청 단위 `pg_advisory_lock(request_unit_id)`는 단일 bigint 공간이라 겹치지 않는다.
   - 자리는 **전용 autocommit 연결**로 잡는다(#395와 같은 방식). 업무 연결에서 잡으면 암묵 거래가 열려
     `transaction_scope`(ADR 0059)의 `require_idle`과 부딪힌다.
   - 개수는 레인별 키 하나에 자리 번호 0..N-1을 두고 `pg_try_advisory_lock`으로 빈 번호 하나를 잡아 센다. advisory lock은 개수를
     세는 자물쇠가 아니기 때문이다. 레인을 넘는 전역 자리는 따로 두지 않는다. 전역 자리가 레인 합(1+1+2+8)보다 작으면 정시 수집이
     backfill이 쥔 자리를 기다리게 되어 레인 분리(EAT-164)가 풀었던 문제가 되살아난다.
   - 레인별 상한(지금 semaphore 값)은 manifest가 아니라 `eatbid/source/policy.py`가 소유한다([#579](https://github.com/Lamyzm/eat-bid-service/issues/579)에서
     소스 정중함 숫자를 모은 파일이다).
2. **자리를 못 잡으면 "빈 성공"이 아니라 이름 있는 실패로 끝낸다.** 정해진 대기 상한 안에 자리를 못 잡으면 run의
   `failure_category`를 새 값 `source-slot-busy`로 닫고 새 exit code로 끝낸다. 75(`SOURCE_THROTTLED`)를 다시 쓰면 `source_hold`의
   지수 보류가 걸리므로 섞지 않는다. `failures/categories.py`의 `EXIT_CODE_BY_CATEGORY`·`OPERATOR_CLOSE_CATEGORIES`를 함께 고친다. 빈 성공(exit 0)은 DAG 뒤 단계가
   기대하는 출력(`source-release-id`·`publication-id` 등)을 비게 만들고, backfill chunk를 기록 없이 건너뛰게 한다(정언명령
   "부분 결과를 기록 없이 공개하지 않는다"). 감시는 레인별 자리 대기 시간과 `source-slot-busy` 회차 수를 따로 본다.
   `productive-freshness:<mode>`(ADR 0092)만으로는 정시 수집 15분 목표를 지키지 못한다. 실패한 capture 뒤의 DAG는 막히고 release는
   `planned`로 남으므로, 그 release를 같은 run으로 이어 갈지 `fail-release`로 닫을지도 이 결정에서 정한다(지금은 비어 있음).
3. **자리를 쥔 시간에 상한을 둔다.** session advisory lock은 서버가 연결 끊김을 알아야 놓는다. OOM·SIGKILL은 커널이 연결을
   닫아 곧 풀리지만, VM 정지·호스트 재시작(이 호스트는 2026-11-10·12-04·12-09에 Windows Update로 재시작됐다)처럼 FIN 없이
   사라지면 서버 keepalive가 알아챌 때까지 남는다. 그래서
   - 자리 연결에 TCP keepalive(libpq `keepalives_idle`·`keepalives_interval`·`keepalives_count`)를 짧게 둔다.
   - 서버 쪽 keepalive(`tcp_keepalives_idle` 등)도 자리 전용 역할에 `ALTER ROLE … SET`으로 짧게 건다. 클라이언트 쪽만으로는
     서버가 죽은 상대를 알아채지 못한다. `idle_session_timeout`은 쓰지 않는다. 소스 호출 동안 자리 연결은 늘 쉬고 있어서
     살아 있는 보유까지 끊는다.
   - 서버가 죽은 상대를 알아채는 시간(`idle + interval × count`)은 대기자의 대기 상한보다 짧아야 한다. 길면 VM 재시작 뒤 대기자가
     모두 `source-slot-busy`로 실패한다. 두 숫자를 함께 정한다. 자리 전용 역할을 새로 만들면 그 GRANT는 `db-provisioning.sql`이
     소유하므로 같은 PR에 넣는다.
   - 연결은 살아 있는데 파드가 매달린 경우(소스 호출이 멈춤)는 위 두 장치로 풀리지 않는다. 자리 보유 시간 상한을 넘은 보유를
     감시가 critical로 알리고, 그 연결을 끊는 운영자 명령을 둔다(`close-stalled-run`처럼 사람이 판정).
     [#586](https://github.com/Lamyzm/eat-bid-service/issues/586)의 run 심박이 그 판정의 재료다.
4. **파드 입장 줄은 지금처럼 Argo가 갖되, workflow 안에서만 센다.** backfill DAG에는 `parallelism`으로 동시에 뜨는 파드 수를
   묶는다. `parallelism`은 그 workflow 안에서만 세므로 죽은 workflow가 다른 workflow를 막지 않는다. 대신 workflow가 둘 뜨면 합이
   두 배가 되므로, 전역 상한은 1번의 DB 자리가 지킨다. DAG의 `parallelism`은 capture와 normalize를 함께 세므로(지금 16인 이유,
   `workflow-template.yaml` 머리 주석) capture만 묶을 자리를 dev에서 먼저 정한다.
5. **옮기는 순서는 겹쳐 두고 빼는 방식이다.**
   1. DB 자리를 semaphore와 함께 잡는다. 순서는 semaphore → DB 자리 → 소스 호출 → 역순 해제로 고정하고, DB 자리 대기 상한을
      그 회차의 `activeDeadlineSeconds`(CronWorkflow 단위. 단계별 마감은 없다. `poll-open.yaml` 21600초, "자물쇠 대기도 이 시간에
      든다")보다 충분히 짧게 둔다. 두 자물쇠가 한 종류씩만 대기 대상이라 순환 교착은 없다.
   2. 30일 동안 레인별 자리 대기 시간, `source-slot-busy` 회차 수, 자리 보유 시간 상한 초과 건수를 본다.
   3. `synchronization.semaphores`와 `semaphore.yaml`을 지운다. `eatbid-lock-release`를 빼는 조건은 "semaphore 죽은 보유 0건"이
      아니다(지운 뒤에는 늘 0이다). **DB 자리 보유가 연결·파드 수명과 어긋난 건수**(`pg_locks`·`pg_stat_activity`로 본다)가
      30일 0건이고, mutex 쪽(#395)도 같은 조건을 채웠을 때다. 그 건수를 세는 감시 기대를 1단계에서 먼저 만들고 30일은 그 기대가
      처음 돈 날부터 센다. 세는 장치가 없으면 0건은 아무것도 말하지 않는다. `stuck-lock` 기대는 ADR 0084처럼 남긴다.

## 채택 전 풀 것

- 파드가 뜬 채 기다리는 비용. semaphore는 대기 단계의 파드를 띄우지 않는다. DB 자리는 파드를 띄운 뒤 기다린다. capture 파드는
  requests 1Gi·limits 2Gi이고(`workflow-template.yaml`), backfill이 `parallelism`까지 뜨면 대기 파드만 수 GiB를 예약한다. 노드
  하나에서 PostgreSQL과 메모리를 다툰다. 자리 연결만큼 `max_connections`도 더 쓴다. 이 합이 노드에 들어가는지 재는 것이 채택의 전제다.
- 같은 레인 안의 대기 순서. `pg_try_advisory_lock` 반복은 대기 순서가 없다. workflow `priority`는 이미 순서를 지켜 주지 못했다
  (`poll-open.yaml:32-36`, 2026-09-10 live 묶음 8개가 backfill 뒤에서 2시간 대기). 그래서 레인을 키로 나눈 것이다(EAT-164).
  잃는 것은 같은 레인 안의 선착순뿐이다. 오래 기다린 chunk가 계속 지는 기아를 재는 지표와 폴링 간격 숫자를 정한다.
- 대기 상한 숫자. backfill은 DAG `parallelism` 16에 자리 8이라 대기 파드가 늘 8개쯤 뜬다. chunk 하나는 성수기에 수 시간 걸린다.
  대기 상한이 그보다 짧으면 정상 상태에서도 `source-slot-busy`가 쏟아진다. backfill 대기는 실패가 아니라 다시 고르는 대상으로 다룰지,
  상한을 chunk 소요 시간 위로 둘지 정한다.
- 운영 읽기 전용 실측: 지난 90일 `monitoring.violation`의 `stuck-lock:*` 중 semaphore 보유 건수와 지속 시간.
- dev 실측: capture만 묶는 `parallelism` 자리와 backfill 처리량.

## 후보와 기각

| 후보 | 판정 | 이유 |
| --- | --- | --- |
| A. 지금대로 Argo semaphore + 10분 풀기 예약 | 지금은 유지(추천안 채택, 사장님 2026-12-11) | 죽은 보유를 고치는 대신 청소한다. 21시간 사례는 "대기는 실패가 아니라 경보가 없다"는 성질에서 나왔고 청소 예약으로는 사라지지 않는다. 그러나 B안의 전제(위 "채택 전 풀 것")가 풀리기 전에는 A가 덜 위험하다 |
| B. DB 자리 + 이름 있는 실패 + 보유 상한 + workflow 안 `parallelism` | 제안 | 쥔 쪽이 죽으면 자물쇠도 사라지는 방향이다. 정언명령 9(Argo는 실행)와 ADR 0084 결정 2(자물쇠는 자원 가까이)가 함께 맞는다 |
| C. semaphore를 두고 DB 자리를 더하기만 | 기각(영구안으로서) | Argo 쪽 죽은 보유가 여전히 회차를 막는다. 두 벌 자물쇠만 남는다. B의 겹침 단계로만 쓴다 |
| D. DB 작업 큐(`FOR UPDATE SKIP LOCKED`) | 기각 | ADR 0084 후보 D와 같은 이유. 두 번째 스케줄러가 된다 |

## Consequences

- "지금 누가 eaT를 부르는가"는 Argo 화면이 아니라 `pg_locks`(등록부의 레인 키)에서 보인다. 관제 화면(#536)이 같은 질의를 읽는다.
- 자리 대기가 `source-slot-busy`라는 이름으로 원장에 남는다. 지금의 "대기는 실패가 아니라 아무도 모른다"는 빈틈이 닫힌다.
- 파드 대기 비용과 연결 수가 늘어난다. 이것이 B안의 가장 큰 값이다.

## 되돌리기

`semaphore.yaml`과 각 단계의 `synchronization.semaphores`를 되살린다. 겹침 단계의 순서(semaphore 먼저)를 지키는 한 코드의 DB 자리는
함께 있어도 상한을 좁히기만 한다. 배포 중간에 옛 파드(DB 자리만)와 새 파드(semaphore만)가 섞이는 구간을 피하려면 되돌리기도
겹침 단계를 거친다.
