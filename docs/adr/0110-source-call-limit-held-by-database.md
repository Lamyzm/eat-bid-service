# 0110 — eaT 호출 자리는 Argo semaphore가 아니라 DB 연결이 쥔다

- Status: Proposed
- Date: 2026-12-10
- Supersedes: 없음(Proposed). 채택되면 [ADR 0084](0084-small-transactions-and-database-owned-locks.md) 결정 2의 마지막 항목
  "외부 소스 호출 한도(source semaphore)는 Argo에 남긴다". 결정 2의 나머지(mart·기준정보 mutex → advisory lock)는 그대로다.
- 관련 작업: [#572](https://github.com/Lamyzm/eat-bid-service/issues/572)(가이드 대조 C),
  [장부 C1.2·C1.9·C4.4·C12.3](../governance/guide-audit/crawler.md)
- 승인: 아직 없음. 사장님·총괄 판단 대기. 이 초안은 대조에서 Accepted ADR과 정면으로 부딪힌 규칙의 근거를 남기려고 쓴다.

## Context

새 프로젝트 가이드(`코드패턴-크롤러` C1·C12, 2026-12-10)는 "Argo mutex나 semaphore로 소스 동시 실행을 막지 않는다"고 적는다.
근거로 우리 사고를 든다. 파드가 죽은 뒤에도 Argo가 자물쇠를 쥐었고, cron이 `Forbid`라 회차가 만들어지지 않았다.

ADR 0084 결정 2는 같은 사고에서 mutex만 DB advisory lock으로 옮겼고, source semaphore는 Argo에 남겼다. 이유는 둘이었다.
semaphore는 DB가 아니라 eaT를 지키는 자물쇠라는 점, 그리고 파드를 띄우기 전에 줄을 세우는 것이 Argo synchronization의
본래 용도라는 점이다. 남은 질문인 "죽은 보유가 semaphore에서도 생기는지는 4단계 뒤 감시로 본다"고 미뤄 두었다.

그런데 그 질문의 답은 이미 운영 기록에 있다.

| 날짜 | 무엇 | 출처 |
| --- | --- | --- |
| 2026-09-19 | 도는 backfill을 `shutdown: Stop`으로 멈추자 그 workflow가 `eatbid-source-backfill` 자리 넷을 쥔 채 끝났다. 다음 회차가 21시간 대기만 했고 어떤 기대도 울리지 않았다(대기는 실패가 아니다) | [collection-runbook §4.3.2](../operations/collection-runbook.md) |
| (재현 기록) | 노드 재부팅·controller 재시작이 capture 파드를 죽이면 죽은 노드가 `eatbid-source-limit` 보유자로 남는다. controller는 `status.synchronization.holding`에서 보유자를 다시 읽어 재시작해도 풀리지 않는다 | collection-runbook "source semaphore 교착" |
| 2026-10-16 | wait 컨테이너가 결과 보고를 끝내지 못하고 죽으면 Argo v4.0.8은 단계를 Failed·회차를 Running으로 두고 자물쇠를 다시 잡는다. `activeDeadlineSeconds`도 끊지 못한다 | collection-runbook, ADR 0069 |

이 꼴은 mutex와 semaphore가 같다. 자물쇠를 자원이 아니라 조정자(Argo)가 쥐면, 쥔 쪽이 죽어도 조정자는 모른다(ADR 0084의
진단 그대로). 그래서 10분마다 도는 `eatbid-lock-release` 예약과 그 전용 권한, 감시의 `stuck-lock` 기대, 손 절차 하나가
semaphore 하나 때문에 남아 있다.

semaphore가 지금 하는 일은 셋이다(`infra/base/workflows/semaphore.yaml`).

1. **레인 사이 상호 배제와 상한.** `eatbid-source-live` 1, `-results` 1, `-reconcile` 2, `-backfill` 8, 과도기 `-limit` 1.
   클러스터가 eaT에 동시에 내는 호출의 합을 한곳에서 본다.
2. **파드 입장 줄.** backfill은 chunk 수백 개를 한 workflow로 띄운다. semaphore가 없으면 수백 파드가 한꺼번에 떠서 기다린다.
3. **수동 제출의 안전장치.** entrypoint를 빠뜨린 제출이 live 자리를 다투던 사고는 ADR 0084 결정 5의 `entrypoint-required`가
   이미 막는다.

## Decision(제안)

1. **레인 사이 상호 배제는 DB가 쥔다.** 소스를 부르는 명령(discover·capture·capture-reference)은 소스 호출 전에 레인별
   자리 `pg_try_advisory_lock(<레인 key>, <자리 번호>)`를 0번부터 상한-1번까지 차례로 시도해 하나를 잡는다. session
   advisory lock은 연결이 끊기면 서버가 놓는다. 파드가 OOM·SIGKILL·노드 재부팅으로 죽어도 죽은 보유가 생기지 않는다.
   - 자리를 못 잡으면 정해진 시간(`lock_timeout`과 같은 뜻의 대기 상한) 동안 다시 시도하고, 그래도 못 잡으면 실패가 아니라
     "할 일 없음"으로 끝낸다. 정시 레인은 다음 회차가 따라잡고, backfill chunk는 백필 전진 예약이 다시 고른다.
   - 레인별 상한은 manifest가 아니라 `eatbid/source/policy.py`가 소유한다([#579](https://github.com/Lamyzm/eat-bid-service/issues/579)에서
     소스 정중함 숫자를 모은 그 파일이다). "클러스터가 eaT에 내는 동시 호출의 합을 한곳에서 본다"는 semaphore의 의도를
     코드 한 파일이 이어받는다.
2. **파드 입장 줄은 workflow 안의 `parallelism`으로 남긴다.** backfill DAG의 chunk 단계에 `parallelism`(지금 semaphore 자리와
   같은 수)을 둔다. `parallelism`은 그 workflow 안에서만 세므로 죽은 workflow가 다른 workflow를 막지 않는다.
3. **옮기는 순서는 겹쳐 두고 빼는 방식이다.**
   1. DB 자리를 semaphore와 함께 잡는다(둘 다 있어도 해롭지 않다. 더 좁은 쪽이 이긴다).
   2. 30일 동안 `pg_locks`의 자리 보유와 수집 지연(`capture-productive-freshness`)을 본다.
   3. `synchronization.semaphores`와 `semaphore.yaml`을 지운다. 그 뒤 30일 동안 semaphore 죽은 보유가 0건이면
      `eatbid-lock-release` 예약을 ADR 0084 4단계의 되돌리기 조건대로 뺀다.

## 후보와 기각

| 후보 | 판정 | 이유 |
| --- | --- | --- |
| A. 지금대로 Argo semaphore + 10분 풀기 예약 | 기각(제안) | 죽은 보유를 고치는 대신 매번 청소한다. 청소 사이 최대 10분, 청소가 못 푸는 꼴(이미 끝난 회차가 쥔 자물쇠)은 사람 몫이다. 21시간 사례는 "대기는 실패가 아니라 경보가 없다"는 성질 때문에 생겼고 청소 예약으로는 사라지지 않는다 |
| B. DB 자리 + workflow 안 `parallelism` | 제안 | 쥔 쪽이 죽으면 자물쇠도 사라진다. 정언명령 9(Argo는 실행)와 ADR 0084 결정 2(자물쇠는 자원 가까이)가 함께 맞는다 |
| C. semaphore를 두고 DB 자리를 권위로 더하기만 | 기각 | Argo 쪽 죽은 보유가 여전히 회차를 막는다. 두 벌 자물쇠만 남는다 |
| D. DB 작업 큐(`FOR UPDATE SKIP LOCKED`) | 기각 | ADR 0084 후보 D와 같은 이유. 두 번째 스케줄러가 된다 |

## 잴 것(채택 전)

- 운영 읽기 전용: 지난 90일 `monitoring.violation`의 `stuck-lock:*` 중 semaphore 보유 건수와 각 지속 시간.
- 정시 레인 파드가 자리를 기다리며 떠 있는 시간. 지금은 semaphore 대기 중에도 파드가 뜨지 않는다. B안은 파드가 뜬 채 기다리므로
  노드 메모리(32GB 호스트, 노드 하나)에 겹치는 파드 수를 잰다.
- backfill에 `parallelism`을 걸었을 때 chunk 처리량이 지금과 같은지 dev에서 한 번.

## Consequences

- "지금 누가 eaT를 부르는가"는 Argo 화면이 아니라 `pg_locks`(advisory lock, 레인 key)에서 보인다. 관제 화면(#536)이 같은
  질의를 읽으면 된다.
- 자리 대기는 실패가 아니라 "할 일 없음"이 된다. 그래서 대기가 길어지면 `capture-productive-freshness`(R6)가 울려야 한다.
  B안은 지금처럼 "대기는 실패가 아니라 경보가 없다"는 빈틈을 R6에 맡긴다.
- 자리를 잡는 연결은 소스 호출이 끝날 때까지 열려 있어야 한다. 업무 거래와 같은 연결이면 session lock이 거래 경계와 섞이지 않게
  `transaction_scope`(ADR 0059) 밖에서 잡고 놓는다.

## 되돌리기

`semaphore.yaml`과 각 단계의 `synchronization.semaphores`를 되살린다. 코드의 DB 자리는 함께 있어도 해롭지 않으므로 지우지
않아도 된다(ADR 0084 3단계의 되돌리기와 같은 꼴).
