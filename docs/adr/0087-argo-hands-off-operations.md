# 0087 — Argo 운영의 손 작업을 Argo가 가진 기능으로 바꾼다

- Status: Accepted
- Date: 2026-12-09
- Supersedes: 없음. [ADR 0084](0084-small-transactions-and-database-owned-locks.md) 결정 5("Argo 위생 셋")를 구현하면서 한 항목을
  구체화한다. 0084는 기본 entrypoint를 "일부러 실패하는 안내 단계"로 바꾸라고 했다. 이 ADR은 기본 entrypoint를 아예 없앤다(결정 4).
  목적은 같고, 파드 없이 검증 단계에서 끝난다. runtime-and-deployment §5.1의 손 동기화 절차는 sync window(결정 1)로 바꾼다.
  [ADR 0069](0069-collection-self-heals-stuck-locks.md)의 자물쇠 풀기 예약은 0084 4단계까지 남긴다.
- 관련 작업: #362. 함께 보는 결정: [ADR 0084](0084-small-transactions-and-database-owned-locks.md)(#347), ADR 0085(CloudNativePG, PR #354)

## Context

2026-12-08 사용자가 "손으로 하는 운영"을 전부 고치라고 했다. 이 ADR은 그중 Argo CD·Argo Workflows 다섯 가지를 다룬다.
아래 표는 2026-12-08~09에 운영 클러스터(`eatbid-prod`, Argo CD v3.5.1, workflow-controller v4.0.8)를 읽기만 해서 잰 것이다.

| 손 작업 | 지금 상태(실측) | 원인 |
|---|---|---|
| 1. 마이그레이션 릴리스는 사람이 auto-sync를 끄고 백업 사이 빈틈(:37~:59)에 손으로 동기화한다 | 백업 1회 11:05:00~11:34:55. 이 30분 동안 ALTER가 lock_timeout 5초에 걸려 대기 마이그레이션 전체가 되감긴다(v0.1.64~66) | 동기화 시각을 Argo CD가 아니라 사람이 정한다 |
| 2. kubectl로 멈춘 예약을 동기화가 다시 깨운다 | 2026-10-07 v0.1.65 수동 동기화가 `suspend: true`를 Git 값 `false`로 되돌렸고, 깨어난 백업이 마이그레이션을 되감았다 | GitOps가 정상 동작한 것이다. 예약을 Git 밖에서 멈춘 절차가 틀렸다 |
| 3. 끝난 작업이 쌓인다 | `eatbid-backfill-advance-1791961200`(Error, 2026-10-14 종료)과 실패 파드 7개가 55일째 남아 있다. 저장된 템플릿 spec에 `secondsAfterFailure: 86400`이 있는데도 안 지워진다 | Argo v4.0.8 `workflow/gccontroller/gc_controller.go`의 `ttl()`은 `Status.Failed()`(=`Phase == Failed`)일 때만 secondsAfterFailure를 쓴다. `Error`는 secondsAfterCompletion이 있을 때만 지운다. 우리는 그 값을 둔 적이 없다 |
| 4. 죽은 자물쇠를 10분마다 청소한다 | `eatbid-lock-release`가 하루 144회 돈다 | wait 컨테이너가 결과 보고 전에 죽으면 WorkflowTaskResult가 `report-outputs-completed=false`로 남고, 노드는 Failed인데 fulfilled가 아니어서 회차가 Running인 채 mutex를 쥔다(ADR 0069) |
| 5. 손 백필에서 진입점을 비우면 수집과 자물쇠를 다툰다 | 2026-09-10 `eatbid-backfill-20251101-20251130-ptphk`가 진입점 없이 제출돼 정시 수집 key를 잡았다 | 템플릿의 기본 entrypoint가 `scheduled-pipeline`이었다 |

4번은 upstream에서 고쳐졌는지부터 봤다.

- v4.0.9~v4.0.16(2026-11-25)의 커밋 90개 중 자물쇠 쪽 수정은 대기열·Terminate·ReleaseAll 관련뿐이다(#16642, #16790, #16791,
  #17304). 결과 보고가 끊긴 노드를 끝내는 수정은 없다.
- 같은 결함이 2026-12-08 [argoproj/argo-workflows#17865](https://github.com/argoproj/argo-workflows/issues/17865) 2번으로 열렸다:
  "`TASK_RESULT_TIMEOUT_DURATION` never fires, so the workflow stays Running for ever". 구제 분기 `taskresult.go:224`는 바로 앞에서
  `TaskResultSynced=false`로 바뀐 노드의 `Completed()`를 다시 묻기 때문에 일반 파드 노드에서는 실행되지 않는다. 그래서
  `TASK_RESULT_TIMEOUT_DURATION`이나 `RECENTLY_DELETED_POD_DURATION` 같은 환경 변수로도 막을 수 없다.
- 관련 열린 PR은 [#17594](https://github.com/argoproj/argo-workflows/pull/17594)(wait 컨테이너가 없는 파드에서 main이 죽은 경우)뿐이다. 우리
  경우(wait 컨테이너가 먼저 죽음)는 다루지 않는다.

## Decision

1. **백업과 과거 기록 mart 시간에는 Argo CD가 동기화를 미룬다.** 전용 AppProject `eatbid`(`infra/argocd/eatbid.appproject.yaml`)를 두고
   운영 Application을 거기로 옮긴다. deny sync window는 둘이다.
   - 매시 :00부터 37분. 백업(:05, 약 30분)보다 5분 먼저 열어서, 동기화가 migration에 닿고 끝날 시간을 둔다.
   - 07·12·16·20시 :35부터 30분. 과거 기록 mart(:40)가 mart 표를 바꿔 끼우는 동안이다.

   두 창 모두 `syncOverrun: true`다. 창이 열리기 전에 시작한 동기화는 끝까지 간다. 끊기면 migration(wave 1)만 지나고 server·web(wave 3)이
   창 끝까지 밀린다. `manualSync: true`로 사람의 장애 동기화는 막지 않는다. `default` 프로젝트는 같은 Argo CD의 다른 저장소 앱과 platform 앱이
   같이 쓰므로 거기에는 창을 걸지 않는다. 프로젝트의 허용 범위(저장소 하나, namespace `eatbid`·`argocd`, cluster-scoped 셋)는 운영 렌더와
   대조하는 계약 시험이 지킨다.
2. **예약 멈춤은 Git이 소유한다.** `ignoreDifferences`로 `spec.suspend`를 빼지 않는다. 뺀다면 kubectl로 멈춘 예약이 Git 밖에서 조용히
   남는다. 그러면 수집이 멈춘 것을 아무도 모른다. 모든 CronWorkflow는 `suspend`를 매니페스트에 bool로 적는다(계약 시험).
   멈춤은 `suspend: true`를 바꾸는 PR로만 한다(ADR 0084 결정 기록 2). 백업을 피하려고 예약을 멈추던 이유는 1번이 없앤다.
3. **끝난 Workflow는 단계와 무관하게 TTL로 거둔다.** 모든 `ttlStrategy`에 `secondsAfterCompletion: 86400`을 둔다. 대상은 WorkflowTemplate,
   그리고 자기 workflowSpec을 가진 예약(백업·감시·자물쇠 풀기)이다. `Error` 회차도 하루 뒤 지워진다. 파드는 owner reference로 같이 지워진다.
   계약 시험이 셋 다 있는지, 템플릿을 부르는 예약이 TTL을 덮어쓰지 않는지 본다.
4. **WorkflowTemplate에 기본 entrypoint를 두지 않는다.** 진입점 없는 제출은 Argo 검증에서 `spec.entrypoint is required`로 거부된다.
   파드도 자물쇠도 만들지 않는다(argocli lint offline으로 확인). 템플릿을 부르는 예약은 모두 entrypoint를 적는다(poll-open에
   `scheduled-pipeline` 추가, 계약 시험). 사람의 백필은 `pnpm ops:backfill`(`tools/ops/argo-backfill.mjs`)로만 낸다. 이 스크립트는
   진입점·mode·날짜를 한 모양으로 채운다. 달력에 없는 날짜나 뒤바뀐 범위, 끝나지 않은 손 백필이 있으면 거절한다. `--submit` 없이는
   매니페스트만 보여 준다.
5. **자물쇠 풀기 예약(`eatbid-lock-release`)은 남긴다.** 고친 Argo 버전이 없고 설정으로도 막을 수 없다(Context). 없애는 길은 두 가지다.
   하나는 upstream이 #17865 2번을 고친 버전으로 올린 뒤 30일 동안 풀기 0건을 확인하는 것이다. 다른 하나는 자물쇠를 Argo가 아니라 DB가
   쥐게 하는 것(ADR 0084)이다. 둘 중 먼저 오는 쪽에서 이 예약을 지운다.

## Consequences

- 마이그레이션 없는 릴리스의 리드 타임이 길어진다. 빌드가 deny 창 안에서 끝나면 창이 닫힐 때까지 기다린다. 매시 37분이 닫혀 있다.
  mart 시각(07·12·16·20시)은 :35부터 다음 시 :37까지 이어서 닫힌다. ADR 0081의 16~19분에 평균 십여 분이 더해지고, 최악은 20시대에 빌드가
  끝나 21:37에 반영되는 경우다. 백업과 겹쳐 마이그레이션이 되감기는 사고를 사람 손 없이 막는 값이다.
- 마이그레이션이 든 릴리스도 auto-sync를 끄지 않는다. 창이 백업을 피해 준다. 사람이 남은 판단만 한다: 평일 08~19시 정시 수집의 반영 거래(2.7~4.7분)와
  재처리의 긴 반영 거래(4시간마다 :25, 회차가 한 시간을 넘기도 함)는 창으로 덮지 않았다. 그래서 마이그레이션 릴리스는 지금처럼
  ADR 0081이 보류하고, 사람이 그 거래가 없는 시각에 태그한다. 창 안의 손 동기화(`manualSync`)는 장애 복구용이다.
  마이그레이션 릴리스에는 쓰지 않는다.
- 백업 창은 매시 pg_dump가 있는 동안만 의미가 있다. ADR 0084 1단계(ADR 0085, WAL 연속 백업)가 pg_dump를 없애면 그 PR에서
  이 창도 지운다. 계약 시험이 창과 `eatbid-db-backup` 예약을 묶어 두었으므로 예약을 지우면 시험이 함께 고치라고 알린다.
- 55일 된 Error 회차는 이 변경으로 지워지지 않는다. GC는 회차에 저장된 spec을 읽으므로 새 TTL은 새 회차부터 적용된다. 사람이
  한 번 지운다(아래 "사람이 할 일").
- AppProject와 Application은 `deploy/prod`를 따라 동기화되지 않는 부트스트랩 자산이다. 병합만으로는 운영이 바뀌지 않는다. 사람이 `kubectl apply`한다.
- 되돌리기: Application의 `project`를 `default`로 되돌려 apply하면 창이 사라진다. 템플릿의 기본 entrypoint를 되살리는 것은 권하지 않는다.

### 사람이 할 일(병합 뒤, 운영 쓰기)

1. `kubectl --context eatbid-prod apply -f infra/argocd/eatbid.appproject.yaml`
2. `kubectl --context eatbid-prod apply -f infra/argocd/prod.application.yaml`, 그다음 `kubectl --context eatbid-prod -n argocd get application eatbid`가 Synced·Healthy인지 본다.
3. 잔해 정리: `kubectl --context eatbid-prod -n eatbid delete workflow eatbid-backfill-advance-1791961200`. 실패 파드 7개는 owner reference로 같이 지워진다.
   이 회차는 2026-10-14에 끝났고 자물쇠를 쥐지 않는다(`status.synchronization` 없음, 2026-12-09 확인).

## Rejected alternatives

- **`ignoreDifferences` + `RespectIgnoreDifferences=true`로 suspend를 Git에서 뺀다.** 급할 때 손으로 멈추기는 쉬워진다. 그 대가로 멈춘 것을
  잊으면 수집이 조용히 멈춘다. 2026-10-14에 35시간 정지를 겪었다. 정지는 알림보다 Git diff로 보여야 한다.
- **`default` 프로젝트에 `applications: [eatbid]` 창을 건다.** 창 자체는 같다. 하지만 `default`는 Git이 소유하지 않는다. 다른 저장소의 앱도 같은
  Argo CD를 쓰므로 프로젝트 설정을 나눠 갖게 된다.
- **poll-open과 재처리 시간까지 창으로 막는다.** 평일 08~19시가 통째로 닫혀 낮 배포가 사라진다. 재처리는 회차 길이가 들쭉날쭉해서 창으로
  덮을 수 없다. 두 거래를 짧게 만드는 것이 ADR 0084의 일이다.
- **workflow-controller `workflowDefaults`로 TTL·podGC를 건다.** v4.0.8에는 동시에 도는 회차가 공유 기본값을 바꿔 기본 hook을 잃는 결함이 있다
  (#17384, 4.0 계열은 #17545로 고침). 또 platform 앱은 auto-sync가 없어 별도 수동 동기화가 필요하다. 매니페스트와 계약 시험으로 같은 효과를 낸다.
- **기본 entrypoint를 "진입점을 적어라"라고 실패하는 단계로 둔다.** 그 단계도 파드 하나를 띄운다. 프로세스 설정 다섯(DB·R2 비밀)을 선언해야
  하는 계약도 받는다. 기본값을 없애면 파드 없이 검증에서 끝난다.
- **얇은 백필 전용 WorkflowTemplate(`templateRef`로 backfill-pipeline 호출)을 둔다.** `templateRef`는 원래 템플릿의 workflow 인자·parallelism·
  TTL·서비스 계정을 물려받지 않는다. 열 개가 넘는 인자를 복제해야 하고, 복제는 갈라진다.
- **Argo Workflows를 v4.0.16·v4.1.7로 올려 자물쇠 문제를 푼다.** 올리면 대기열 쪽 수정(#16790 등)은 얻지만 이 결함은 고쳐지지 않았다. 버전
  올리기는 이 ADR과 별개로 판단한다.

## 출처

- Argo CD sync window(필드·deny 우선·manualSync·timeZone): [Sync Windows](https://argo-cd.readthedocs.io/en/stable/user-guide/sync_windows/).
  `syncOverrun`·`description` 필드는 운영 CRD `appprojects.argoproj.io`(v3.5.1) 스키마에서 확인했다.
- Argo Workflows TTL·podGC: [Cost Optimization — Limit The Total Number Of Workflows And Pods](https://argo-workflows.readthedocs.io/en/latest/cost-optimisation/),
  GC 판정 코드 [`workflow/gccontroller/gc_controller.go@v4.0.8`](https://github.com/argoproj/argo-workflows/blob/v4.0.8/workflow/gccontroller/gc_controller.go)의 `ttl()`과
  [`workflow_types.go@v4.0.8`](https://github.com/argoproj/argo-workflows/blob/v4.0.8/pkg/apis/workflow/v1alpha1/workflow_types.go)의 `WorkflowStatus.Failed()`
- 결과 보고 구제 분기가 실행되지 않는 결함: [argoproj/argo-workflows#17865](https://github.com/argoproj/argo-workflows/issues/17865) 2번
- v4.0.8 이후 수정 목록: `gh api repos/argoproj/argo-workflows/compare/v4.0.8...v4.0.16`(커밋 90개)
- workflowDefaults 결함: [argoproj/argo-workflows#17384](https://github.com/argoproj/argo-workflows/issues/17384)
