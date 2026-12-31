# 0150 — Argo 템플릿과 예약은 마이그레이션 뒤에 바뀐다

- Status: Accepted
- Date: 2026-12-31
- Supersedes: [ADR 0091](0091-migrations-retry-locks-and-release-automatically.md)의 sync wave 순서 가운데 dataplane
  `WorkflowTemplate`을 wave 0에 둔다는 부분(결정 1의 마지막 문장, Consequences의 셋째 항목). 잠금 재시도·자동 릴리스·Job 시한은 그대로다.
- 관련 작업: [#1582](https://github.com/Lamyzm/eat-bid-service/issues/1582)

## Context

`WorkflowTemplate`·`CronWorkflow`에는 sync-wave가 없어 0이었다. migration(wave 1)이 백업의 표 잠금을 기다리는 동안(최대 55분) 새
dataplane 이미지가 옛 schema 위에서 돌았다. 2026-12-31 v0.1.443 반영에서 `eatbid-value-check-replay`가 아직 없는 열을 읽고
`UndefinedColumn`(exit 64)으로 실패했다. ADR 0091은 이런 실패가 잦아지면 순서를 옮기는 것을 검토한다고 적었다. 백업은 매시간 돌고
약 32분이 걸려 마이그레이션이 든 배포의 절반 넘게가 이 시간과 겹친다.

## Decision

1. **모든 `WorkflowTemplate`·`CronWorkflow`를 server·web과 같은 sync-wave 3에 둔다.** prod·dev overlay가 kind로 고르는 patch
   하나씩을 가진다. 순서는 wave 0(postgres·Secret·ConfigMap·RBAC) → 1(migration) → 2(db-provisioning) → 3(server·web·Argo 템플릿과
   예약)이다. 새 템플릿은 따로 적지 않아도 같은 순서를 받고, `infra/tests/test_workflow_contract.py`가 렌더 결과를 지킨다.
2. **dataplane 이미지를 쓰지 않는 예약도 함께 옮긴다.** 백업 예약은 migration이 기다리는 대상이지만, 도는 회차는 만들 때 spec을
   복사해 가지므로 템플릿이 바뀌는 시점의 영향을 받지 않는다. 빈 클러스터에서는 schema가 서기 전에 덤프할 데이터가 없다.
3. **같은 wave 안의 순서는 정하지 않는다.** `workflowTemplateRef`는 회차를 만들 때 읽는다. 예약과 템플릿 사이의 짧은 틈에 만들어진
   회차는 다음 회차가 따라잡는다. wave 0에서도 같았다.

Argo CD v3.5.1은 `WorkflowTemplate`에 health 판정이 없고, `CronWorkflow`는 `SpecError`·`SubmissionError`일 때만 `Degraded`이며
`Progressing`을 내지 않는다. wave 3은 마지막 wave라 sync가 그 객체의 health를 기다리지 않는다. wave 0~2에는 템플릿이나 예약을 기다리는
객체가 없어 빈 클러스터 첫 배포도 같은 순서로 끝난다.

## Consequences

- migration이 잠금을 기다리는 동안 예약 작업은 옛 템플릿·옛 이미지로 돈다. 추가만 하는 마이그레이션에서는 옛 코드가 그대로 동작한다.
  지우거나 이름을 바꾸는 마이그레이션은 옛 server처럼 옛 dataplane도 살펴야 한다.
- migration이 실패하면 템플릿과 예약도 옛 것으로 남는다. 템플릿·예약만 고치는 변경도 migration이 성공해야 반영된다. 이미 있는 예약과
  백업은 옛 spec으로 계속 돈다.
- `suspend: true` 커밋도 migration 뒤에 적용된다. migration보다 먼저 예약을 멈추려면 마이그레이션이 없는 릴리스로 먼저 낸다. 감시 줄의
  DB 스위치 `watch-pause`는 그대로다.
- wave 0의 ConfigMap·Secret·RBAC에서 항목을 지우면 옛 템플릿이 wave 3까지 그 항목을 찾는다. 지우기는 옛 템플릿이 더 쓰지 않는 릴리스
  다음에 낸다.

## Rejected alternatives

- **dataplane 이미지를 쓰는 템플릿만 이름으로 고른다.** 새 템플릿을 더할 때마다 목록을 고쳐야 하고, 이미지가 없는 참조 예약을 빠뜨리기
  쉽다.
- **템플릿마다 base에 annotation을 적는다.** base는 Argo CD 순서를 모르며 product overlay만 Argo를 전제한다.
- **wave를 두지 않고 dataplane이 schema 호환을 확인한 뒤 실행한다.** 기다리는 동안의 회차가 여전히 일을 못 하고, 확인 코드를
  진입점마다 둬야 한다.

## 출처

- Argo CD v3.5.1 `resource_customizations/argoproj.io/CronWorkflow/health.lua`, `gitops-engine/pkg/sync/sync_context.go`(마지막 wave의
  hook이 아닌 객체는 적용하면 sync가 끝난다)
