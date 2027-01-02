---
id: RUNTIME-AND-DEPLOYMENT
status: active
canonical_for: argo-runtime-execution-and-deployment-topology
last_reviewed: 2026-12-21
review_trigger: argo-cd-or-workflows-topology-cluster-move-or-release-path-change
---

# 런타임·Argo·배포·운영

## 1. 책임 분리

> **Argo CD는 원하는 배포 상태를 맞추고, Argo Workflows는 데이터 작업을 실행한다.**

Argo CD가 crawler를 직접 실행하거나 CronJob을 관리하는 것을 데이터 오케스트레이션으로
간주하지 않는다. 목표 상태에서는 Kubernetes CronJob, 애플리케이션 내부 scheduler,
Argo Workflows가 같은 수집을 중복 예약하지 않는다.

## 2. 수집 workflow

```mermaid
flowchart LR
    plan[1. plan request units]
    discover[2. discover source IDs]
    capture[3. capture details to R2]
    normalize[4. normalize pending observations]
    validate[5. validate schema + TOT_CNT + invariants]
    publish[6. publish core revisions atomically]
    marts[7. rebuild affected marts]
    verify[8. verify freshness + counts]

    plan --> discover --> capture --> normalize --> validate --> publish --> marts --> verify
    validate -->|invalid| quarantine[(quarantine)]
```

각 단계가 R2와 어느 `ingest`·`core`·`mart` 표에 무엇을 어떤 transaction·잠금 경계로 쓰는지는
[수집 쓰기 지도](ingestion-write-map.md)가 모듈 단위로 답한다.

`marts`(7)는 `WorkflowTemplate`의 실제 task이며 `project` 뒤에 붙고 CLI `build-marts`를 부른다.
mutex는 전용 **`eatbid-open-snapshot-build`**다([ADR 0133](../adr/0133-collect-all-day-every-day.md) 결정 3). `eatbid-core-publication`과
같으면 mart 빌드가 다음 수집의 발행을 막고, 과거 기록·업체·학습·값 계산의 `eatbid-mart-build`와 같으면 밤에도 도는 정시 수집이 몇십 분짜리
계산 뒤에서 기다린다.

**새로 지어도 같은 내용이면 활성 스냅샷 build를 그대로 쓴다(ADR 0133 결정 2).** 목록에서 온 값, 공고마다의 최신 개정본, 제외 기록, 계산 버전과
이미지가 활성 build 때와 같을 때이고 상한은 25분이다. 발행은 건너뛰지 않으며, 활성 포인터가 움직이지 않으므로 web 캐시도 비우지 않는다.
그동안 화면의 `○○까지 반영`은 다음 build가 올라올 때까지 30분 남짓 앞 회차의 시각에 머물 수 있다. 규칙은 `mart/open_snapshot_reuse.py`가 소유한다.

**`marts`는 열린 공고 스냅샷만 만든다(2026-09-29, EAT-300, [ADR 0060](../adr/0060-history-marts-on-schedule.md)).**
열린 공고를 읽는 `scheduled-pipeline`(poll-open)·`reconcile-pipeline`(daily-reconcile)에만 붙고, backfill·replay DAG는
`project`·`replay`에서 끝난다. 과거 기록 mart(`org_round_summary`+품목 다리표, `win_rate_distribution_monthly`)는
CronWorkflow `eatbid-history-marts`가 매일 07:40·12:40·16:40·20:40 KST에 같은 템플릿의 entrypoint `history-marts`
(CLI `build-history-marts`)로 만든다. 입력은 가장 늦게 발행된 publication이고, 그것을 같은 `calc_version`으로 이미
반영한 활성 build가 있으면 아무것도 하지 않고 성공한다. mutex는 `eatbid-mart-build`(스냅샷 단계는 쓰지 않는다), priority는 40이다. 발행마다
세 mart를 다 만들던 때 poll-open 한 회차가 36~46분(그중 marts 16~29분)이 되어 하루 72회 계획 중 5~24회만 돌았다.
시각의 근거(개찰 반영·기존 예약과의 분 충돌)는 ADR 0060 결정 4와 `history-marts.yaml` 주석이다.
다음 예약까지 들어온 결과는 서버가 `core`에서 함께 읽으므로 홈의 결과 건수는 이 예약을 기다리지 않는다([ADR 0140](../adr/0140-round-summary-reads-fresh-collections.md)).
예약이 밀리면 화면이 틀리는 대신 조회가 느려진다. 서버가 `core`에서 읽을 발행이 쌓이기 때문이다.
업체 상세가 읽는 업체 회차 mart(`firm_round_entry`)는 이 묶음에 들지 않는다. CronWorkflow `eatbid-firm-marts`가 매일 21:36 KST에
entrypoint `firm-marts`(CLI `build-history-marts --set firm`)로 하루 한 번 만든다. 입력 고르기와 "이미 반영했으면 건너뛴다"는 같고, mutex도
같은 `eatbid-mart-build`, priority는 학습 맞춤 값(30)보다 낮은 25다(#935, [ADR 0099](../adr/0099-firm-lookup-reads-firm-round-mart.md) 결정 3).
같은 transaction이 그 줄에서 업체마다 지난달까지 12달을 세어 `firm_period_summary`에 넣는다. 예약을 따로 두지 않으므로 두 표의 수가 어긋나지 않는다([ADR 0157](../adr/0157-firm-period-summary-and-operator-firm-list.md)).
그 뒤에 수집한 공고는 회차 요약과 같은 방법으로 서버가 `core`에서 함께 읽는다([ADR 0141](../adr/0141-firm-rounds-read-fresh-collections.md)).

**학습 맞춤은 수집 DAG 밖의 entrypoint 둘이다([ADR 0076](../adr/0076-learned-pick-as-recommended-amount-engine.md)).** 같은 `WorkflowTemplate`의
`learned-pick-train`이 매달 3일 03:10 KST에 개찰 달 M 모형을 2025-06부터 M−2달까지의 자료로 학습하고 M−1달로 검증해
`mart.learned_pick_model` build로 활성화한 뒤 값 계산을 잇는다. `learned-pick-values`는 매일 17:10·21:10 KST에 계산 대상
업체(이용권과 자리가 있는 계정에 등록된 업체 전부, `app.learned_pick_value_target` view와 `app.account_seat` — ADR 0118, [ADR 0156](../adr/0156-values-only-in-account-seat-region-and-one-ticket-set-per-notice.md) 결정 14)와 그 자리의 지역에 열린 마감 전 하한 90% 공고의 값을
`mart.learned_pick_value` build로 만들고 대상 업체마다의 결과를 `mart.learned_pick_value_firm`에 남긴다. 둘은 과거 기록 mart와 같은 mutex
`eatbid-mart-build`를 그보다 낮은 priority로 잡는다 — 전국 자료 읽기가 다른 mart 전량 읽기와 겹치지 않게 하려는 ADR 0060의
이유 그대로다. 시작할 때 발행된 publication 하나를 입력 시점으로 고정하고, 값 build는 활성 build가 (입력 publication, 모형 build, 대상
업체 집합)이 같고 새로 만들 줄이 없으면 다시 만들지 않는다 — 그렇지 않으면 키에 직전 활성 build를 함께 실어, 대상이 바뀌었다 같은 집합으로 돌아와도 이미
물린 build의 키와 겹치지 않게 한다. 새 build를 만들 때 활성 build가 같은 규칙의 것이면 관측 입력이 같은 공고의 줄은 옮겨 적고 새 공고·입력이 바뀐 공고·새
업체만 활성 모형으로 계산한다. 개찰 달은 묻지 않아 다음 달에 개찰하는 공고도 계산하고, 모형이 바뀌어도 이미 만든 줄은 그대로 둔다([ADR 0148](../adr/0148-one-k2-value-list-per-notice-one-ticket-per-business-number.md) 결정 2). 실행 시간 상한과 죽은 자물쇠 풀기는 ADR 0069를 따른다. core와 `app` 계산 대상 view는
읽기만 한다. 학습 단계만 dataplane의 `learn` 이미지 꼴(CPU torch, §5)에서 돌고, 값 계산은 두 entrypoint 모두 기본 꼴에서 numpy로
돈다 — 모형은 npz 배열로 저장되므로 추론에 torch가 필요 없다(ADR 0076 2026-12 한시 보완 2).

막 등록한 업체와 새 공고는 CronWorkflow `eatbid-learned-pick-waiting-firms`(5분마다, entrypoint `learned-pick-waiting-firms`)가 다음 정규 회차보다
먼저 값을 만든다(#1535, #1614, ADR 0148 결정 2). 같은 명령에 `--only-if-waiting`을 더해 부르며, 활성 값 build에 없는 대상 업체가 있거나 그 build가
값을 만든 업체에게 옮겨 적을 줄이 없는 대상 공고(새 공고·정정된 공고·새로 받은 자리 지역의 공고)가 있을 때만 이어서 계산한다. 없으면 활성 모형·대상 업체·활성 값 build·대상
공고·그 build의 줄을 읽고 끝나며 지난 시장은 읽지 않는다.
mutex·priority·실행 시간 상한이 정규 회차와 같아 두 회차가 함께 계산하지 않는다. 뒤에 mutex를 잡은 회차는 앞 회차가 만든 build를 보고 할 일이 없음을
확인한다. 과거 기록 mart나 월 학습이 mutex를 쓰는 동안에는 이 회차 하나만 기다리고 다음 회차들은 만들어지지 않는다(`Forbid`). 이어서 실패해도 감시 알림은
발생과 해소 한 번씩이다. 그러려고 끝난 실패 회차를 둘 남긴다(`failedJobsHistoryLimit: 2`). 마감이 12시간 안인데 값이 없는 공고는 기대
`value-pending-near-deadline`이 알린다([runbook §4.18](../operations/collection-runbook.md)).

`learned-pick-train`(#284)은 학습을 build를 열기 전에 하고, 그달 운영 모형이 이미 활성이면 다시 배우지 않는다. 손으로 다시 돌릴
때는 `argo submit --from workflowtemplate/eatbid-dataplane -n eatbid --entrypoint learned-pick-train -p award-month=YYYY-MM`이고,
`award-month`를 비우면 기준 시각의 서울 달을 배운다. 학습 파드 자원과 실측은 ADR 0076의 2026-12-10 보완에 있다. "그달 개찰 모형이
4일 09:00 KST까지 활성화되지 않음"(`learned-pick-model-missing`)은 2027-01부터 본다.

**2026-12 모형은 학습이 아니라 연구 동결본이다(ADR 0076 2026-12 한시 보완).** 이미지에 실린 연구 동결본
(`learned_pick/frozen/k2-2026-12.npz`)을 운영자 entrypoint `learned-pick-model-import`(`-p frozen-month=2026-12`)로 한 번 올린다.
이 entrypoint는 어떤 예약에도 들지 않으며 운영 DB 쓰기라 사람이 부른다.

**업체 재생 성적은 5분마다 도는 entrypoint 하나다([ADR 0090](../adr/0090-value-models-behind-one-port.md) 결정 8, [ADR 0123](../adr/0123-value-model-firm-month-score-in-dataplane-replay.md)).** 같은
`WorkflowTemplate`의 `value-check-replay`가 성적 대상 업체(app 확인 대상 + 값 받는 등록 업체)와 활성 성적을 읽어 계산할 업체 하나를
고르고(성적이 없거나 끝 달이 지난 달보다 앞선 업체), 없으면 쓰지 않고 바로 끝난다.
있으면 core 지난 18달을 한 스냅숏으로 읽어 그 업체의 지난 12달을 B0·K2·V6로 재생하고 `mart.value_model_score` 새 build로 올린다. mutex는
`eatbid-mart-build`이고 priority는 과거 기록 mart(40)·학습 맞춤(30)·재처리 전진(20)보다 낮고 회수(10)보다 높은 15다 — 정시 수집 뒤의 mart 짓기를 밀어내지 않는다. 회차마다
대기 줄 수를 결과에 남기고, 운영 기대 `value-check-target-waiting`이 대상 수에 맞춘 시간 안에 성적에 오르지 않은 대상(확인 대상과 값 받는 등록 업체)을 알린다.
DB 일시 오류로 실패한 계산은 다음 회차가 모두 세 번까지 다시 하고, 계산 오류는 같은 달에 되풀이하지 않는다(ADR 0123 2026-12-24 보완). 지난 달 K2 모형은
이미지에 실린 연구 달별 모형(`value_check/archive/`)을 운영자 entrypoint `value-check-model-archive`로 한 번 보관한다(활성화하지 않음).
절차는 [확인 대상 재생 운영](../operations/value-check-replay.md)이 소유한다.

web 읽기 캐시 무효화는 **새 pod도 새 task도 아니다**. `project`가 발행을 끝낸 뒤, `build-marts`가
활성 포인터를 옮긴 뒤 그 프로세스가 직접 web ClusterIP Service(`EATBID_WEB_INTERNAL_URL`, 기본
`http://web`)의 `POST /internal/cache/revalidate`를 부른다(ADR 0036). 무효화 시점을 아는 것은 새 사실을
방금 공개한 그 프로세스이고, 그 판단을 workflow YAML로 옮기면 같은 판단이 두 곳에 산다.
실패는 발행·빌드를 실패시키지 않고 JSON 한 줄(`event: "cache-revalidate-failed"`)로만 남으며, 화면은
`cacheLife` 상한(최대 1시간) 안에서 스스로 회복한다. 요청은 터널·Ingress를 지나지 않고, 밖에서 온
`/internal` 요청은 Traefik `ipAllowList` middleware가 403으로 닫는다.

정부 코드 reference 적재는 같은 `WorkflowTemplate`의 별도 entrypoint `reference-pipeline`이다
(ADR 0035). DAG는 `capture-reference`(공식 파일 GET → sha256 → R2 → `ingest.raw_observation` →
`source_release` 봉인) → `project-reference`(`core.code_release`·`code_release_member`·`code_value`·
`code_label_observation`·`code_mapping` 투영) 둘이며, `capture-reference`는 스케줄 수집과 같은
`eatbid-source-live` semaphore를 eaT 수집과 공유하고, `project-reference`는 기준정보 투영끼리만 core 발행 mutex로 줄을 선다(§3,
2026-09-11 EAT-164 — 월 1회·짧게 끝나는 실행이라 backfill 전용 key에 두면 backfill이 며칠 도는 동안
밀린다). 별도 스케줄러·CronJob은 만들지 않는다(AGENTS 9). 같은 파일 sha256이면 release manifest
unique가 두 번째 봉인을 막으므로 재실행이 안전하다.

`verify`(8)는 아직 별도 pod로 만들지 않는다. build의 `verified` 전이가 이미 저장된 행을 다시 세어
`row_count`를 고정하므로 pod 하나를 더 띄우는 값이 증명되지 않았다(AGENTS 11).

하나의 `WorkflowTemplate`과 dataplane 이미지로 다음 모드를 실행한다.

| mode | 목적 | 초기 예약 |
|---|---|---|
| `watch` (ADR 0115, Accepted·감지까지 구현, 예약은 `suspend: true`로 배포) | 새 공고 감지. 목록을 다 읽고 활성 발행에 없던 공고만(공고당 3회까지) 부른 뒤 공고별 현재 상태를 갱신하고, 값·사업장 파생값은 사건이 제출하는 별도 Workflow가 잇는다(§2.9) | 24시간 2분 간격 |
| `poll-open` | 열린 공고·변경을 짧은 지연으로 반영. 상세는 목록 신호가 바뀐 공고만 다시 부른다(§2.4) | 매일 24시간 10분 간격(§2.5, [ADR 0133](../adr/0133-collect-all-day-every-day.md)) |
| `poll-results` | 개찰 결과(명단)를 공개 뒤 몇 분 안에 core에 반영. 목록은 다 읽고 상세는 상태 라벨이 바뀐 공고만 부른다(§2.7, [ADR 0064](../adr/0064-results-only-collection-lane.md)) | 매일 24시간 5분 간격(ADR 0133) |
| `daily-reconcile` | 전체 상태·변경·개찰·낙찰을 재대조. 창 안 공고 전부의 상세를 부르는 강제 재호출이다 | 일 1회 |
| `backfill` | 날짜×지역×상태 범위를 채움. 창을 고르는 판단은 사람이 아니라 예약이 하고 사람은 floor date를 선언한다([ADR 0052](../adr/0052-backfill-progress-recovery-and-advance.md)) | 전진 CronWorkflow |
| `replay` | 기존 raw를 새 parser/projector version으로 재해석 | ad hoc |
| `reference` | 정부 공개 코드 파일을 새 code release로 적재 | 월 1회 (`reference-pipeline` entrypoint) |
| `learned-pick-train` | 개찰 달 하나의 학습 맞춤 모형을 CPU로 학습하고 이어서 값 계산(`learn` 꼴) | 매달 3일 03:10 KST |
| `learned-pick-values` | 이용권 계정의 업체마다 그 계정이 든 자리의 지역에 열린 마감 전 하한 90% 공고의 학습 맞춤 값 계산(기본 꼴의 numpy) | 매일 17:10·21:10 KST. ADR 0115(Accepted)를 구현하면 값은 발행 사건이 공고 단위 원장에 쌓고 이 회차는 하루 1회 재대조(`values-reconcile`)로 바뀐다 |
| `learned-pick-waiting-firms` | 활성 값 build가 다루지 않은 대상 업체나 공고가 있을 때만 값 계산을 잇는다. 자리를 새로 받은 지역의 공고도 여기서 채운다. 이미 있는 값은 옮겨 적는다(#1535, ADR 0148 결정 2) | 5분마다. 새 업체를 사건으로 채우면(ADR 0115 결정 16) 없앤다 |
| `learned-pick-model-import` | 이미지에 실린 연구 동결 모형을 모형 build로 올림(2026-12 한시 보완) | 운영자가 부름 |
| `backfill-reserve-price-draws` | 지난 공고의 예비가격 후보를 정규화 기록에서 `core.reserve_price_draw`로 옮김(한 번, [ADR 0134](../adr/0134-reserve-price-draw-and-opening-day.md)) | 승인받아 운영자가 부름 |

스케줄은 `CronWorkflow`로 선언하고 실제 네트워크 제한에 맞춰 조정한다. 수집 스케줄(`poll-open`·
`daily-reconcile`)이 ad hoc `backfill`에 밀리지 않는 보장은 `workflowSpec.priority`가 아니라 source
semaphore key 분리다 — 스케줄 수집은 `eatbid-source-live`, backfill은 `eatbid-source-backfill`을 잡아
아예 같은 대기열에 서지 않는다(§3, 2026-09-11 EAT-164). `priority: 100`(2026-09-07, EAT-93)은 남아
있지만 같은 key를 다투는 두 수집 스케줄 사이 순서로 역할이 좁아졌다 — §3이 그 경위를 설명한다.
`parser-version` 기본값은 `eat-v3`다(2026-09-07, EAT-75; 그 전 `eat-v2`는 2026-09-06 EAT-69). 상세
응답의 명단·낙찰·재공고 블록을
읽는 version이 아니면 하한율·투찰·낙찰 core 테이블이 비어 있는 채로 발행되고, `eat-v3`는 같은 블록에
참가제한지역 라벨을 더해 같은 `auction.v2`로 싣는다. 기본값 전환은 v0.1.21 이미지 배포 뒤의 별도 커밋으로 했다
([`collection-runbook.md`](../operations/collection-runbook.md) §2, [ADR 0038](../adr/0038-additive-ingestion-fields-and-parser-version.md)).

### 2.1 모드가 날짜 창이 되는 곳 (2026-09-04, EAT-34)

`mode`는 WorkflowTemplate parameter에서 `discover` 단계의 `EATBID_WORKFLOW_MODE`를 거쳐 CLI
`eatbid discover --mode`로 그대로 전달된다. 창 번역은 manifest가 아니라
`apps/dataplane/src/eatbid/pipeline/collection_window.py`가 `--as-of`의 서울 날짜로 수행한다.
근거는 [수집 모드별 날짜 창 실측](../evidence/source-boundary/2026-09-03-collection-mode-windows.md)이다.

| mode | `--start-date`/`--end-date` | 출처 |
|---|---|---|
| `poll-open` | 오늘 하루 | CLI가 `--as-of`에서 번역, 인자로 주면 거부 |
| `poll-results` | 오늘 하루 | poll-open과 같다. CLI가 `--as-of`에서 번역, 인자로 주면 거부 |
| `daily-reconcile` | 오늘-6일 ~ 오늘 | CLI가 `--as-of`에서 번역, 인자로 주면 거부 |
| `backfill` | 사람이 지정 | `argo submit --from workflowtemplate/eatbid-dataplane --entrypoint backfill-pipeline -p mode=backfill -p start-date=YYYYMMDD -p end-date=YYYYMMDD` |

`eatbid-dataplane`의 기본 진입점은 일부러 실패하는 안내 단계 `entrypoint-required`다(ADR 0084 결정 5). 예약과 수동 제출은
모두 `entrypoint`를 적는다. 빠뜨린 제출은 semaphore·DB에 닿기 전에 실패하고, `infra/tests`가 예약과 운영 문서의 제출 예시를
검사한다.

단계 사이의 정체성은 `discover`가 workflow uid에서 결정적으로 파생해 output parameter로 넘긴다.
`capture`는 `discover`의 `external-bid-id-chunks`로, `normalize`는 확장된 `capture`의
`observation-ids`로 fan-out하고 `validate`·`project`는 detail run 정체성으로 발행한다. CLI
`--result-dir`가 machine result를 파일로 남기므로 workflow는 stdout을 파싱하지 않는다.

### 2.2 backfill 구간 분할 단위와 중복 제거 (2026-09-06, EAT-46)

**과거 구간을 여러 실행으로 나눌 때 한 실행의 창은 달력 월 하나다.** 근거는
[목록이 남긴 네 질문의 실측](../evidence/source-boundary/2026-09-06-list-open-questions.md) §6이다.

창이 입찰기간 겹침 필터라 인접 창은 같은 공고를 다시 돌려주고, `discover`는 창 사이 중복을
제거하지 않으므로 그 겹침이 상세 재호출로 그대로 번진다. 한 공고가 걸리는 창 수의 기댓값은
`1 + 입찰기간 / 분할`이고 실측 입찰기간은 중앙 6일이다.

| 분할 | 공고당 창 수 | 2026-08을 그 분할로 돌 때의 상세 호출 |
|---|---|---|
| 1일 | 7.02 | 약 99,000 |
| 7일 | 1.86 | 약 26,000 |
| 30일 | 1.20 | 16,973 (실측 `TOT_CNT`) |
| 90일 | 1.07 | — |

피크 월의 고유 공고는 약 14,100건이고 30일 창의 `TOT_CNT` 16,973이 이미 그 1.20배다. 같은 달을
주 단위로 쪼개면 26,000건, 하루씩 쪼개면 99,000건의 상세를 부른다.

무릎이 7일과 30일 사이이고 90일로 넓혀 얻는 것은 0.13창뿐인데 실패한 실행이 다시 도는 범위가
3배가 된다. 달력 월은 사람이 재현·추적하기 쉽고 급식 공고가 몰리는 납품 월 경계와 맞으며, 피크
월도 `PAGE_SIZE=1000` 기준 17페이지로 `SOURCE_PAGE_BUDGET`(기본 100) 안이다. 그 page size는 CLI
기본값이 아니라 WorkflowTemplate discover 단계의 `EATBID_DISCOVER_PAGE_SIZE` env가 정하며, 예산과의
곱이 월 창 상한을 덮는지는 `infra/tests/test_workflow_contract.py`가 검사한다.

중복 제거 규칙:

- 중복 제거 키는 숫자 `ETN_BID_ID`다. 표시용 `ETN_BID_NO`의 사슬 기준선으로 합치지 않는다 —
  재공고 차수는 서로 다른 `AuctionAttempt`다(AGENTS 2·4, [ADR 0006](../adr/0006-identifiers-and-code-schemes.md)).
- 한 창 안의 중복은 계약이 막는다. `parse_bid_list_page`가 페이지 안 유일성을, `discover_release`가
  페이지 사이 유일성을 검사하고 위반을 `SOURCE_CONTRACT`로 닫는다.
- 창 사이 중복은 제거하지 않는다. 같은 공고를 새 관측으로 다시 캡처하되 R2가 content hash로 앉히고
  정규화 fingerprint가 같으면 기존 canonical revision을 재사용한다.
- `TOT_CNT` 대조는 창 단위 사실이다. 여러 창을 합친 고유 건수를 `TOT_CNT` 합계와 비교하면 겹침만큼
  항상 어긋나므로 그렇게 검증하지 않는다.

### 2.3 fan-out 단위는 발견 건이 아니라 chunk다 (2026-09-06, EAT-79)

**`capture`와 `normalize`의 pod 하나는 공고 여러 건을 순차로 처리한다.** 근거는
[수집 cutover와 첫 backfill](../evidence/collection/2026-09-06-collection-cutover-first-backfill.md) §6이다.
건당 pod 하나일 때 상세 한 건은 약 17초였고 그중 소스 응답은 약 7초뿐이라 나머지는 pod 생성·wait
컨테이너·종료 비용이었다. 2026-08 한 달 목록이 16,973건이므로 그 구조로는 한 달 백필이 약 80시간,
12개월이 40일이다.

| 값 | 소유자 | 내용 |
|---|---|---|
| chunk 크기 50 | `apps/dataplane/src/eatbid/pipeline/chunk.py` | manifest가 아니라 코드가 갖는다. workflow 인자에 숫자를 두면 매니페스트가 CLI와 별개의 두 번째 설정 원천이 된다 |
| `external-bid-id-chunks` | `discover` output parameter | 봉인된 manifest 순서 그대로 나눈 JSON 배열의 배열. capture가 이것으로 fan-out한다 |
| `observation-ids` | `capture` output parameter | chunk 하나가 실제로 관측한 ID 목록. normalize가 같은 단위를 이어받는다 |
| `--external-bid-ids-json` / `--observation-ids-json` | CLI | chunk는 argv 한 칸의 JSON 배열이다. 모양 검사(비어 있지 않음·고유·양의 숫자)는 인자 단계가 fail-closed로 한다 |

바뀌지 않는 것: 건별 `request_unit`·raw 객체·관측 grain, source semaphore(chunk pod 단위로 잡히므로
소스 동시 호출은 그대로), `parallelism: 4`, `retryStrategy` 부재. 평평한 `external-bid-ids`는 pod 안에
파일로 남지만 output parameter가 아니다. 피크 월이면 아무 단계도 읽지 않는 그 목록만으로 workflow
status가 수백 KB 늘어난다.

### 2.4 poll-open은 목록 신호가 바뀐 공고의 상세만 다시 부른다 (2026-09-07, EAT-76)

**`poll-open`의 `discover`는 목록 전부를 관측하되 상세 request unit은 마지막으로 봉인된 정기 수집
release의 목록과 비교해 달라진 공고에만 만든다.** 결정과 요청 수 비교는
[ADR 0037](../adr/0037-poll-open-detail-refetch-policy.md)과
[ADR 0136](../adr/0136-poll-open-skips-bid-count-only-refetch.md), 운영 실측은
[poll-open 재호출 정책 전후](../evidence/collection/2026-09-07-poll-open-refetch-policy.md)다.
규칙의 소유자는 `apps/dataplane/src/eatbid/pipeline/refetch_policy.py` 하나이고 기준 읽기는
`refetch_baseline.py`가 R2의 목록 원본을 검토된 파서로 다시 읽어 만든다.

| 재호출 이유 | 조건 |
|---|---|
| `new` | 기준 목록에 없던 `ETN_BID_ID`(재공고 차수도 새 ID라 여기 든다) |
| `signal-changed` | `ETN_BID_STT_NM`·`BID_END_DT`·`LAST_CHG_DT` 중 하나라도 다름. `BID_CNT`만 다른 공고는 마감 시각부터만 부른다(ADR 0136) |
| `deadline-passed` | 기준 관측 시각과 이번 `--as-of` 사이에 `BID_END_DT`가 지남 |
| `post-deadline-window` | `BID_END_DT` 뒤 2시간 안에서 기준 관측 이후 마감 기준 30분 칸이 바뀐 회차(개찰 뒤 명단이 들어오는 구간을 신호와 무관하게 30분 해상도로 따라간다, §2.6) |
| `no-baseline` / `full-mode` | 봉인된 기준이 없거나 `daily-reconcile`·`backfill` 모드 — 목록 전부 |

바뀐 것과 바뀌지 않은 것:

- 목록 dataset의 `expected_count`는 여전히 `TOT_CNT`이고 발견 manifest도 목록 전부다. 상세 dataset과
  detail run의 `expected_count`는 **이번 회차가 계획한 request unit 수**다. 봉인 조건 "계획한 것을 전부
  관측했다"(ADR 0025)는 그대로이며, `TOT_CNT`와 상세 수가 같아야 한다는 옛 가정만 뗐다.
- 기준은 파생물(mart)이 아니라 R2의 목록 원본이고, 봉인된 release만 기준이 된다. 상세 캡처가 실패해
  봉인되지 않은 회차는 기준에서 빠지므로 그 회차에만 보였던 변화는 다음 회차가 다시 잡는다.
- `discover`는 `detail_count`·`refetch_reasons`·`baseline_source_release_id`를 machine result로 남긴다.
  "왜 이 공고를 이번 회차에 안 불렀나"는 그 파일과 request unit 부재로 답한다.
- 상세 0건인 회차도 목록 관측·봉인·발행까지 가고, 스냅샷 단계는 내용이 같으면 활성 build를 그대로 쓴다(ADR 0133 결정 2). capture는 `withParam: []`로
  건너뛰어지고 그 output `observation-ids`의 `valueFrom.default: "[]"`가 normalize를 같은 방식으로
  건너뛰게 한다. Argo v4.0.8은 건너뛴 task의 선언된 output에 default만 채운다.
- 창 사이 중복 제거(§2.2)는 여전히 하지 않는다. 이 정책은 poll-open의 회차 사이 판단이며 backfill 창
  분할의 비용 모델(달력 월)을 바꾸지 않는다.

### 2.5 poll-open 주기 10분과 신규 공고 노출 SLO 15분 (2026-09-10, EAT-151)

> ADR 0115(Accepted, #629)가 이 절의 SLO를 "공고가 투찰 가능해진 뒤(게시와 입찰 시작일 중 늦은 쪽) → 공고와 값이 함께 보임, 24시간 p95 10분·p99 30분" 하나로 바꾼다(§2.9).
> 그 SLO를 구현할 때까지 아래가 운영 사실이다.

**`poll-open`은 매일 24시간 10분마다 돈다(`*/10 * * * *`, `timezone: Asia/Seoul`).** 2026-12-24 전에는 평일 08:00~19:50에만 돌아, 저녁과
주말에 올라온 공고는 다음 아침에야 보였다.
2026-09-05 cutover의 30분 주기로는 신규 공고가 최대 35분 늦게 보였다(회차 실행 3~5분, 신규 공고 하루
60→133건, [2026-09-10 걸어본 기록](../notes/2026-09-10-web-walkthrough.md) §5). 상세는 신규·변경 공고만
부르므로(§2.4) 회차를 늘려 더해지는 소스 호출은 회차당 준비 요청 하나와 목록 page 1~2장(성수기 약 8장)뿐이다.
마감 전에 투찰만 들어온 공고는 상세를 부르지 않는다. 투찰 수는 목록 원본과 스냅숏에 회차마다 남는다(ADR 0136). 하루 회차 수는 24→72(2026-09)→144(2026-12)다.

- **밤과 저녁의 다른 예약과 다투지 않는다.** 백필은 소스 semaphore key가 다르고, 과거 기록·업체·학습·값 계산은 mart mutex가 다르다(ADR 0133 결정 3).
  재대조(07:00)는 스냅샷 단계에서만 정시 수집과 순서를 지킨다. 겹침을 시간대를 막아서 풀지 않는다.
- **밤과 주말의 0건은 정상이다.** 감시는 회차가 시작했는지(`capture-freshness`, 결과 수집은 `results-freshness`, 45분)를 요일과 시각 없이 보고, 0건이 이어지는 것은 평일 9~16시에만 본다.
  `poll-open`은 상세가 0건이어도 목록 원본이 앞 회차와 달라졌으면 0건으로 세지 않는다(ADR 0136).

- **SLO: 신규 공고가 eaT에 뜬 뒤 15분 안에 우리 화면에 보인다.** 근거는 주기 10분(공고가 tick 직후에 떠도
  다음 tick까지 10분) + 회차 실행 최대 5분(discover→marts, 2026-09-10 실측 3~5분) = 15분이다. 발행·mart
  활성화 직후의 web 캐시 무효화(ADR 0036)가 성공한다는 전제이며, 실패하면 위의 `cacheLife` 상한이 더해진다.
- 실행이 10분을 넘기면 그 사이 tick은 `concurrencyPolicy: Forbid`로 만들어지지 않고, 실행이 끝나면 마지막으로
  놓친 tick 하나만 `startingDeadlineSeconds`(600초 = 주기) 안이라 곧바로 늦게 만들어진다(Argo v4.0.8
  `workflow/cron/operator.go`의 `shouldOutstandingWorkflowsBeRun`). 회차는 겹치지 않고 연달아 돌며, 그런
  회차에 뜬 공고는 SLO를 넘길 수 있다.
- 5분으로 더 올리는 것은 10분 주기로 몇 주 동안 회차 실행 시간(workflow status의 단계별 duration)과 소스 응답
  시간(`ingest.request_unit.attempt_count`, `SOURCE_THROTTLED` 부재)을 관측해 실행이 주기의 절반을 안정적으로
  밑돌고 소스가 늘어난 목록 호출을 제한 없이 받는 것이 확인된 뒤의 별도 결정이다.
- `infra/tests/test_workflow_contract.py`가 schedule 문자열과 timezone을 단언한다. 화면의 "마지막 수집 · 다음
  수집" 표시는 그 값을 주는 endpoint가 없어 이 변경의 범위가 아니다(EAT-124).

### 2.6 성수기 오전에 poll-open 회차가 부풀지 않게 한다 (2026-10-10, EAT-329)

**마감 뒤 창의 재호출은 30분 칸마다 한 번이고, 평일 08~11시 정각에는 전진 백필이 새 창을 열지 않는다.**
성수기 오전에는 개찰 결과가 우리 화면에 오기까지 소스 몫보다 우리 몫이 컸다.

| 관측 (2026-09, 하한율 90, 운영 DB 읽기) | 값 |
|---|---|
| 성수기(09-21) poll-open 회차 | 4회, 각 190·193·162·141분, 회차당 상세 5,774~7,139건 |
| 평시 평일(09-15) poll-open 간격 | 4~15분 |
| 상세 한 건 응답 | 평시 0.65초 → 성수기 1.6초(전진 백필 동시 8과 같은 소스를 씀) |
| 명단이 처음 보인 상태 | 오전 개찰 3,086건 전부 `낙찰` 전이와 함께, `개찰` 상태의 명단 0건 |
| 예정 개찰 → 명단이 우리 DB에 | 가운데값 159분, 40분 안 5.8% |

- **명단은 소스가 낙찰 전이 때 처음 준다.** 그 전이는 상태 라벨 변화라 `signal-changed`가 곧바로 잡는다. 그래서
  주기를 줄여도 가운데값은 거의 움직이지 않는다. 줄일 수 있는 것은 낙찰 뒤 다음 회차가 시작하기까지 기다리는
  시간(성수기 1~3시간)이고, 그것은 회차 하나의 크기가 정한다.
- **마감 뒤 창.** ADR 0037은 창의 비용을 "마감 건수 × 4회"(30분 주기 네 회차)로 셌는데 §2.5의 10분 주기에서
  같은 창이 회차마다 걸려 12회가 됐다. 이제 창 안에서는 마지막 봉인 기준의 관측 시각과 이번 `--as-of`가 마감
  기준 다른 30분 칸일 때만 다시 부른다(`POST_DEADLINE_REFETCH_INTERVAL`). 주기와 무관하게 창 안 재호출은
  네 번이고, 상태가 바뀐 공고는 칸과 무관하게 `signal-changed`로 즉시 부른다. 봉인되지 못한 회차는 기준이
  되지 못하므로 그 회차가 놓친 칸은 다음 회차가 다시 부른다. 창 안 몫은 회차당 약 3분의 1이 된다.
- **전진 백필.** 아래의 08시는 정시 수집이 08시에 시작하던 때의 기준이다. 08~11시를 비우는 까닭(성수기 오전에 소스를 비켜 준다)은 정시 수집이 24시간 도는
  지금도 같다. `backfill-advance`는 평일 `0 0-7,12-23 * * 1-5`, 주말 `0 * * * 0,6`이었다(2026-10-16부터 평일 05~19시도 비운다, §2.8). 07시 회차는 창
  하나(실측 15~25분)라 08시 전에 끝나고, 길어져도 `concurrencyPolicy: Forbid`라 새 창은 열리지 않는다.
  하루 진도는 평일 24창에서 20창으로 준다(2026-10-16 하루 동안 평일 05~19시도 비웠다가 같은 날 되돌렸다, §2.8). 재처리 전진(replay-advance)은 소스를 부르지 않아 이 변경에서
  그대로 두지만 발행 mutex를 함께 쓰므로, 08:25 회차가 poll-open 발행을 늦추는지는 아래 실측 항목에 넣는다.
- 효과는 `refetch-reasons`(workflow output)의 `post-deadline-window` 몫, 회차 실행 시간과 그 안의 발행 mutex
  대기로 다음 성수기(10월 하순)에 잰다. 결과 전용 차선은 §2.7로 들였다(2026-10-11).

### 2.7 개찰 결과 전용 수집 줄 (2026-10-11, EAT-335, ADR 0064)

**`poll-results`는 매일 24시간 5분마다(`*/5 * * * *`) 목록을 다 읽고, 상태 라벨이 바뀐 공고의 상세만 다시 부른다.** 2026-12-24 전에는 평일
09:00~12:25에만 돌아 오후 개찰은 정시 수집이 받았다. 명단은 낙찰
전이 때 처음 공개되므로(§2.6) 이 줄은 정시 수집 회차 크기와 무관하게 공개 뒤 몇 분 안에 명단을 core에 앉힌다.

- 진입점 `results-pipeline`은 discover·capture만 결과 전용 key `eatbid-source-results`(1)를 쓰는 변형이고 normalize·validate·
  project는 scheduled-pipeline과 같다. 매시 백업(:05~:36)·재대조·백필·학습·값 계산과 key나 mutex를 함께 쓰지 않는다. marts는 잇지 않는다 — 스냅샷 활성화가 마지막 build 승리라 오래된 poll-open build와 앞뒤가
  뒤집힌다. 목록 스냅샷은 poll-open이 다음 회차에 맞춘다.
- 기준 release는 모드별이다(`refetch_baseline.baseline_run_modes`). poll-open·daily-reconcile은 그 둘의 봉인 release만, 결과 줄은
  그 둘에 자기 release를 더해 고른다. 결과 줄 release가 정시 수집 기준이 되면 새 공고와 마감 연장·정정을 정시 수집이 놓친다.
- 새 공고·마감·정정·마감 뒤 창은 poll-open 몫이다. 기준이 없으면 결과 줄은 아무것도 부르지 않는다.
- 효과는 예정 개찰 → 명단 첫 관측의 시간대별 가운데값과 30·45·60분 안 비율로 잰다. 2026-10-12(월)이 v0.1.69 기준선이다.
  결과 줄 project가 `eatbid-core-publication`을 기다린 시간과 결과 줄 시간대의 `SOURCE_THROTTLED`·보류 횟수도 함께 본다 — 보류가
  한 번이라도 걸리면 결과 줄을 멈춘다(ADR 0064 중단 조건).
- 공고 상세·명단 조회가 최신 개정본을 관측 순으로 고르기 전(EAT-333)에는 결과 줄을 배포하지 않는다. 투영 순으로 고르면 늦게
  끝난 정시 수집 회차가 결과 줄이 앉힌 낙찰을 화면에서 잠시 되돌린다.

### 2.8 무거운 줄이 발행 mutex를 오래 쥐던 문제와 하루짜리 우회 (2026-10-16, EAT-362 → EAT-366)

**2026-10-16 저녁부터 다시 예전 시각이다. 재처리 전진은 `25 */4 * * *`, 전진 백필은 평일 `0 0-7,12-23 * * 1-5`·주말 매시.**
같은 날 낮에는 아래 이유로 두 줄을 평일 업무 시간 밖으로 옮겼고(EAT-362), 발행 mutex를 없앤 뒤(EAT-366, ADR 0070) 운영에서
동시 반영을 확인하고 되돌렸다. 확인: 수동 재처리(2021-06 창)의 반영 거래가 18:55~19:35 열린 동안 정시 공고 수집 19:00·19:10·
19:20·19:30 회차가 2.7~4.7분에 반영됐고 3분마다 본 잠금 대기는 0건이었다. 아래는 그 전의 기록이다. 두 줄은
발행 mutex(`eatbid-core-publication`)를 오래 쥔다. 백필은 2만 건 안팎의 창 하나가 100~265분이고 그 project 단계가, 재처리는
회차 전체가 mutex를 쥔다. 그동안 정시 공고 수집·개찰 결과는 반영 단계에서 기다리고 Forbid로 사이 회차가 사라진다.

| 관측 | 값 |
|---|---|
| 2026-10-14 백필 12시 회차 | 13:43까지 mutex 보유, 공고 수집 74분 공백 |
| 2026-10-16 재처리 08:25 회차(2021-06 창) | 58분 보유 뒤 사람이 멈춤. 08:30 공고 수집·09:00 개찰 결과가 반영 대기, 08:40~09:20 회차 없음 |

- 자원은 원인이 아니다. 재처리 파드는 CPU 0.5개·메모리 325 MiB였다. 원인은 core에 쓰는 실행을 하나씩만 두는 mutex이고, 그
  규칙(서로 다른 실행의 활성화가 엇갈리지 않게, §3)은 그대로 둔다.
- 낮에도 무거운 줄을 돌리려면 그 줄의 발행을 짧은 조각으로 나눠 사이사이 정시 수집이 끼어들게 해야 한다. 이것은 "검증된 실행
  단위로 원자적으로 발행한다"는 규칙을 건드리므로 별도 ADR의 결정이다. → ADR 0084 결정 1(#364)이 반영을 공고 회차 묶음
  거래(기본 20회차, 운영 실측 회차당 0.12~0.22초라 거래 하나 2.4~4.4초)로 나눴다. 묶음마다 걸린 시간은 project 파드 stderr에
  `{"event":"projection-batch",...}` 한 줄로 남고, 묶음 크기는 dataplane 설정 `PUBLICATION_PROJECTION_BATCH_SIZE`다(0이면
  옛 한 거래). 멈춘 반영은 마지막 묶음 커밋(`projection_progressed_at`) 뒤 1시간으로 판정한다(`validated`는 그대로 6시간).
- 07:00 아침 정리는 실시간 줄이라 그대로 둔다. 성수기에는 406분까지 걸려(2026-09-23) 업무 시간에 mutex를 쥘 수 있다.
- 같은 날 EAT-366(ADR 0070)이 공고 투영·재처리의 발행 mutex를 없앴고, 위 확인 뒤 밤 전용 예약을 되돌렸다.
- 밤 전용을 지키던 `infra/tests/test_heavy_lanes_off_hours.py`는 지웠다. 대신 project·replay에 발행 mutex가 다시 생기지 않음을
  `test_workflow_contract.py`가 단언한다.

### 2.9 공고 하나가 사건이다: 감시 줄과 사건 이음 (2026-12-10, #629, ADR 0115 Accepted)

**결정과 이유는 [ADR 0115](../adr/0115-auction-event-drives-collection-and-values.md), 조각 순서·용량 모델은
[계획서](../superpowers/plans/2026-12-10-watch-and-process-now.md)가 소유한다.** 이 절은 승인 뒤의 실행 모양만 적는다.

```mermaid
flowchart LR
    tick[CronWorkflow eatbid-watch\n24시간 2분, 파드 하나] --> discover[discover\n목록 전부 + 활성 발행에 없던 공고]
    discover -->|새 공고 없음| stop[회차 끝]
    discover --> capture --> normalize --> validate --> project[project\npublication 활성화]
    project --> snap[활성화 거래: 사건 줄 event_chain pending\n커밋 뒤 짧은 거래로\n열린 공고 현재 상태 관측 순 upsert]
    snap --> submit[resource create\nevent-chain-publication_id-시도]
    tick -. 다음 회차가 성공 기록 없는 사건 재제출 .-> submit
    submit -.-> values[event-chain ① 값\n입력 열 키 → 값 원장]
    values --> derived[② 사업장 파생값] --> cache[③ web 캐시 무효화]
    reconcile[daily-reconcile 07:00\nvalues-reconcile 04:40] -. 같은 템플릿·같은 키 .-> project
```

- 사건은 publication 하나이고 DB(`ingest.event_chain`)가 기억한다. 활성화 거래가 사건 줄을 만들고, 수집 DAG는 이음을 기다리지 않고 같은 `WorkflowTemplate`의 `event-chain`을
  시도 번호를 단 이름으로 제출한다(Forbid 아래 감지 간격 보호). 성공 기록이 없는 사건은 다음 감시 회차가 다시 낸다.
  이음은 그 발행이 만든 개정본(`publication_record`)만 다룬다. 백필·재처리 발행은 값(①) 없이 ②·③만 잇는다.
- 값은 입력 열을 키로 한 덧붙이기 원장 하나에 쌓이고 `eatbid-mart-build` mutex를 잡지 않는다. 내용이 같은 재호출은 다시 계산하지 않는다. 시장 입력은
  개찰 달마다 모형과 함께 짓는 시장 묶음에서 읽는다.
- **값 대상은 전국이다(지금 코드도 그렇다, 2026-12-11 개정, ADR 0115 결정 13~17).** 값 받는 업체 × 마감 전 전국 하한 90% 공고 × 모델 전부. 개찰 달마다 짓는 시장 묶음(창 특징·집계·겹침·창 투찰 열, `mart`의 결정적 npz)을
  이음 파드가 한 번 읽고, 업체 기억은 묶음만으로 그 자리에서 만든다. 새로 값 받는 업체는 `target-firm` 사건이 열린 공고를 채운다. 업체가 넣지 않은 공고의 값 줄은
  마감 7일 뒤 `mart-reap`이 지우되 공고 id 10% 표본은 남긴다. 서버는 값을 계산하지 않고 원장을 읽으며, 값이 없으면 B0 → 전국 규칙으로 물러선다.
- 정시 수집의 재호출 기준은 지금 그대로(`poll-open`·`daily-reconcile`의 최신 봉인 release)다. 감시 줄 release는 기준이 아니다. 대가는 새 공고 상세를 두 줄이 한 번씩 부르는 것이다.
- 끝에서 끝까지 SLO의 시각(게시 `FRST_REG_DT`, 입찰 시작, 감지, raw, 발행, 값)은 `monitoring.auction_latency` view가 묶고 기대 `auction-e2e-slo`가 판정한다.
- 감시 줄 소스 semaphore는 `eatbid-source-watch`(1)이다. 공용 보류(ADR 0055) 중 감시 회차는 `held`로 성공 종료한다. 감시 줄이 맞은 403·429도 처음부터 공용 보류를 열고, 보류가 한 번 열리면 감시 줄은 10분 주기로 물러선다.
- 실행 상한 15분, 실패 회차는 `onExit`가 닫는다. 공고 단위 상세 실패(404·원천 계약 위반)는 감시 모드에서 run을 실패시키지 않고 quarantine → 제외 원장으로 받는다(ADR 0061 보충, 봉인 등식은 그대로). 20분 넘은 `running` 감시 run은 다음 회차가 닫는다.
  죽은 회차는 3분 이하 간격으로 도는 `lock-release`가 푼다. 잠깐 멈추는 스위치는 `ingest.watch_control`의 `paused_until`(2시간 상한)이고, 쓰는 길은
  entrypoint `watch-pause`(멈춤·풀기·사람 확인) 하나다. **첫 켜기 = suspend를 푸는 커밋, 2시간 스위치 = 켠 뒤의 잠깐 멈춤**이다. 예약은 `suspend: true`로
  들어오고, 그것을 `false`로 바꾸는 커밋이 운영 승인이다. 오래 끄는 것도 `suspend: true` 커밋이다. 꺼진 동안 감시 경보 기대는 평가되지 않는다(ADR 0115 결정 3).
- 회차 하나는 entrypoint `watch-pipeline`의 파드 하나가 `eatbid watch-tick`으로 돈다(#636). 정시 수집 DAG와 같은 명령(discover·capture·normalize·validate·project)을
  한 프로세스가 잇고, 단계 경계마다 연결이 비었는지 본다. run·release·발행 id는 discover 템플릿과 같은 규칙으로 Workflow uid에서 나온다.
  순서는 20분 넘은 열린 감시 run 정리 → 멈춤 → 공용 보류(`held`, 물러서기 시각 기록) → 물러서기(사람 확인 전 10분 간격) → discover다.
  새 공고가 없으면 목록 release를 봉인하고 기대 0건 상세 run을 닫고 끝난다(`no-new`, 발행 없음). 공고 단위 실패 수는 발행 검증보다 먼저 센다.
  회차마다 `ingest.watch_tick`에 한 줄을 남기고, 실패가 아닌 회차만 클러스터 밖 heartbeat를 친다(`eatbid-alerting`의 `WATCH_HEARTBEAT_URL`, 없어도 회차는 돈다).
  실패·상한 초과로 끝난 Workflow는 `onExit` `watch-close`가 그 uid의 열린 run만 닫고 회차 줄은 쓰지 않는다 — 죽은 회차는 "줄 없음"으로 남는다.
  감시 run은 재처리 후보 SQL에서 빠진다(수집 창 재처리는 정시 수집 run만 본다).
  아침·저녁 상태 보고의 크롤러 구획에 감시 한 줄이 붙는다 — 결과별 회차 수, 첫 기록 뒤 예약 대비 "줄 없음"(실패와 따로), 새 공고 수, eaT 호출 수. 기간에 기록이 없으면 빈 회차를 지어내지 않는다.
- 열린 공고 스냅숏은 build 통째 교체 대신 공고별 현재 상태(`mart.open_auction_current`)다. 순서는 관측 순(ADR 0065)이고 닫힘은 묘비 줄로 남긴다.
- 예약 칸: 감시 줄은 매 2분이라 분을 고르지 않는다. 감시 줄은 홀수 분(`1-59/2`)이다. 한시 조치(계획서 조각 0)의 값 회차는 `:54`(매시 백업 :05~:36, 재처리·개찰 결과 :25를 피함)를 쓴다.

## 3. 실행 안전장치

- source semaphore를 스케줄 수집·기준정보용 `eatbid-source-live`와 backfill 전용
  `eatbid-source-backfill`로 나눈다(ConfigMap `eatbid-workflow-limits`, 각 capacity 1, 새로 시작하는
  실행 기준 합 2). 상한 1로 시작해 관측 후 늘렸으나(2026-09-05) key 하나만 2로 올리면 대기열에
  수백 묶음이 쌓인 backfill이 두 자리를 다 가져가므로 2026-09-11(EAT-164) 나눴다. 지금 ConfigMap
  항목은 이 배포 시점에 이미 돌던 backfill이 스냅샷으로 쥔 과도기 key `eatbid-source-limit` 때문에
  셋이지만(제거 조건은 semaphore.yaml), 동시 사용은 그 실행이 끝날 때까지도 여전히 2다. 아래에서 더
  설명한다.
- **소스가 우리를 막으면 다음 정시 실행이 그 결정을 읽는다**(ADR 0055). 준비 요청, 목록, 상세 가운데
  어느 요청이든 403·429를 받으면 `ingest.source_hold`에 보류를 적는다. 이미 열린 보류가 있으면 새로 적지 않는다(ADR 0133 결정 5). 길이는 지난 24시간의 보류 수로 15분부터 두 배씩 늘어 24시간에서 멈춘다.
  전진의 `decide`는 열린 보류가 있으면 `has-window=false`로 조용히 건너뛰고, poll-open의 `discover`는 소스를
  부르기 전에 `SOURCE_THROTTLED`(75)로 끝나 `cron-workflow` 위반이 사람에게 든다. 프로세스 안 재시도와
  `retryStrategy`는 정시 실행의 경계를 넘지 못하므로 이 결정은 표에 있어야 한다. 사람이 부르는 백필·replay는
  보류를 보지 않는다.
- **공고 투영과 재처리는 발행 mutex 없이 동시에 돈다**(2026-10-16, EAT-366, [ADR 0070](../adr/0070-concurrent-projection-with-reference-locks.md)).
  발행은 여전히 한 거래로 통째로 반영된다. 발행끼리 함께 쓰는 core 공유 행(코드값·기관·업체·업체 계정·공고)은 고치지 않고
  가리키기만 하므로 참조 잠금(`FOR KEY SHARE`)을 걸고, 이 잠금은 서로 막지 않는다. 자기 발행·실행 상태 행만 `FOR NO KEY
  UPDATE`다. 새 행을 함께 만드는 경합은 unique와 `on conflict`로 풀고, 자연 키가 없는 기관 행만 그 기관 코드 하나로
  advisory 거래 잠금을 걸어 줄을 세운다. "최신 개정본"은 관측 번호 순이라(ADR 0065) 거래가 끝나는 순서와 무관하다.
  기준정보 투영(`project-reference`·`project-code-vocabulary`)만 자기들끼리 mutex로 줄을 선다.
- **멈춘 회차는 사람 손 없이 풀린다**(2026-10-16, EAT-361, [ADR 0069](../adr/0069-collection-self-heals-stuck-locks.md)).
  예약이 모두 `concurrencyPolicy: Forbid`라 끝나지 않는 회차 하나가 그 예약의 다음 회차를 전부 지운다. 그래서 모든
  CronWorkflow는 `activeDeadlineSeconds`를 갖는다(자물쇠 대기 포함, 정상 실측 최대보다 길게). 재시작으로 죽은 단계가
  쥔 자물쇠는 상한이 끊지 못한다 — 단계가 이미 실패해 있어 끊을 파드가 없다. 그것은 `eatbid-lock-release`가 10분마다
  Terminate와 결과 보고 완료 표시로 풀고, 주인이 놓은 자물쇠를 아직 기다리는 회차를 깨운다. 이 예약은 전용
  ServiceAccount(Workflow patch·WorkflowTaskResult patch만)로 돌고 자물쇠·DB를 쓰지 않으며 `Replace`다. 이미 끝난
  회차가 남긴 자물쇠는 감시가 critical `stuck-lock`으로 알리고 사람이 [runbook §4.4](../operations/collection-runbook.md)
  마지막 단계로 푼다.
- pod는 stateless다. hostPath, 로컬 SQLite, 공유 JSON 파일을 단계 계약으로 쓰지 않는다.
- 각 실행/관측/로그에 `run_id`, correlation ID, Git SHA, image digest, parser/projector version을 남긴다.
- 목록 응답의 `TOT_CNT`와 실제 발견 건수를 request unit 단위로 정확히 대조한다. 상세 캡처 건수는
  `TOT_CNT`가 아니라 그 회차가 계획한 상세 request unit 수와 대조한다(§2.4, ADR 0037).
- `PAGE_SIZE` 상한 1000은 소스 정책이 아니라 우리 정책이다. 소스는 5000까지 절단 없이 돌려주며 묶는
  것은 `BID_LIST_MAX_RESPONSE_BYTES`(16 MiB)와 행당 약 1.8 KB, 즉 약 9,300행이다(2026-09-06 실측,
  EAT-46). 1000은 그 한계의 9분의 1이라 여유가 있으므로 유지하되 "소스가 거부한다"로 설명하지 않는다.
- 한 건이라도 조용히 누락되면 성공 처리하지 않는다. failure count가 있으면 비영(0이 아닌) exit다.
- chunk 안의 한 건이 실패해도 그 chunk 전체를 실패로 접지 않는다. 실패한 건만 실패로 기록하고
  나머지는 계속 관측하되, 실패가 남은 chunk는 반드시 비영 exit로 끝나 DAG가 뒤 단계를 잇지 못한다.
  계속 진행할지는 취향이 아니라 run ledger의 상태가 정한다. `SOURCE_THROTTLED`와 `SOURCE_CONTRACT`는
  그 자리에서 run을 실패로 닫아 뒤의 건이 terminal state로 거부되므로 남은 건을 시도하지 않고,
  `CONFIGURATION`은 애초에 그 건의 문제가 아니다. 계속 도는 것은 응답 자체가 오지 않은
  `TRANSIENT_NETWORK`와 그 관측 하나에 갇힌 `DATA_QUARANTINED`뿐이다. 실패가 범주별로 섞이면
  종료 코드는 먼저 멈춰야 할 범주를 따른다(`SOURCE_THROTTLED` → `CONFIGURATION` →
  `SOURCE_CONTRACT` → `TRANSIENT_NETWORK`). 삼킨 실패와 격리는 건마다 한 줄 JSON으로
  stderr에 남으며 최종 실패와 같은 비밀값 제거 규칙을 쓴다(2026-09-06, EAT-79).
- **격리는 chunk의 실패가 아니다.** 격리는 그 관측의 최종 상태로 ledger에 남고(ADR 0014) release는
  격리 수를 포함해 봉인된다(ADR 0025). 그래서 normalize chunk는 격리만 남으면 0으로 끝나고 발행 가능
  여부는 `validate`가 정한다 — release를 먼저 봉인한 뒤 격리가 있으면 publication을 `DATA_QUARANTINED`로
  실패시키고 프로세스도 그 category로 종료한다(레코드 범위 격리를 제외 원장에 적고 발행을 계속하는 것은
  ADR 0061의 결정이며 EAT-294에서 구현한다 — 그 전까지는 지금 문장대로 동작한다). chunk가 65로 죽으면 validate가 오지 못해 release가
  영원히 `planned`로 남고 replay 입구도 막히므로 그렇게 하지 않는다(2026-09-10, EAT-122).
- 단계는 run ledger에서 재개한다. `capture`는 같은 run에서 이미 `captured`인 상세 unit을 소스에 다시
  묻지 않고 기존 관측 id를 그대로 chunk 출력에 싣는다. 그래서 실패한 chunk pod만 다시 돌리면
  (`argo retry`, [collection-runbook.md](../operations/collection-runbook.md) §4) 못 받은 건만 마저
  받는다. 이 재개는 같은 run·같은 이미지 안의 일이며, 이미지가 바뀐 뒤에는 lineage가 막으므로
  (ADR 0015) 새 backfill이 답이다(EAT-122).
- retry는 timeout/일시적 네트워크/일시적 5xx만 대상으로 한다. 403, 429, 차단 신호, 계약 위반,
  인증/설정 오류는 무한 재시도하지 않고 명시적으로 중단한다.
- 그 retry는 WorkflowTemplate이 아니라 CLI 프로세스 안에서 한다. `retryStrategy`를 두면 source
  semaphore 밖에서 pod가 늘어나므로, semaphore 안에서 도는 dataplane이 횟수와 총 대기 시간 상한을
  가진 지수 backoff로 직접 다시 보낸다. 응답이 오지 않은 실패만 다시 보내며, 응답이 도착한 뒤의
  전송 중단·decoding 실패·크기 초과는 다시 보내도 같은 결론이라 즉시 중단한다. 상한은 manifest가
  아니라 `SOURCE_RETRY_*` 설정이 소유한다(2026-09-06 backfill 실측, EAT-72).
- **backfill은 정기 수집과 다른 source semaphore key를 쓴다**(`eatbid-source-backfill` vs
  `eatbid-source-live`, `infra/base/workflows/semaphore.yaml`, 2026-09-11 EAT-164). 처음에는
  `spec.priority`로 같은 semaphore 큐 안에서 backfill보다 앞세우는 방식이었다(2026-09-07, EAT-93).
  그런데 2026-09-10 18:53 poll-open 회차는 그 priority를 가진 채로도 discover 이후 상세 수집
  10묶음 중 8개가 backfill chunk(기본 priority 0) 뒤에서 2시간 대기하다 끝났다 — "대기 큐는 priority
  내림차순 → 생성 시각 순"(Argo Workflows sync manager) 가정이 template 수준 semaphore에서는 실제로
  지켜지지 않음을 보인 관측이며, 그 원인 규명은 이 변경의 범위가 아니다(EAT-164 non-goal). 그래서
  보장을 priority가 아니라 key 분리로 옮겼다: `discover`·`capture`는 `eatbid-source-live`를 잡고,
  `discover-backfill`·`capture-backfill`이라는 변형이 `eatbid-source-backfill`을 잡는다. 이 변형은
  YAML anchor로 `discover`·`capture`의 `container`·`inputs`·`outputs`를 그대로 물려받고
  `synchronization`만 다르다 — Argo semaphore의 `configMapKeyRef.key`가
  `{{workflow.parameters.mode}}` 같은 workflow parameter 치환을 지원한다는 근거가 없어(공식 문서의
  semaphore 예시는 모두 고정 문자열이고, dynamic key 요청인
  [argoproj/argo-workflows#11890](https://github.com/argoproj/argo-workflows/issues/11890)도
  2023-09 이후 미해결로 "semaphore key는 ConfigMap에 미리 정의된 고정 값만 받는다"는 현재 상태를
  전제한다) 같은 template 안에서 mode로 key를 바꾸는 대신 template을 나눴다. backfill은
  `WorkflowTemplate`의 별도 entrypoint `backfill-pipeline`으로 돌며(§2.1 표의 submit 명령),
  `normalize`·`validate`·`project`는 semaphore가 없는 단계라 `scheduled-pipeline`과 정의를
  그대로 공유한다(`marts`는 잇지 않는다 — ADR 0060). `spec.priority: 100`(poll-open·daily-reconcile)은 남아 있지만 이제는 같은
  `eatbid-source-live`를 다투는 두 수집 스케줄 사이 순서와 컨트롤러 큐 일반의 의미로 좁아졌다.
  `replay`는 기존 raw를 새 parser/projector version으로 재해석만 하고 소스를 다시 부르지 않으므로
  두 key 어느 쪽도 잡지 않는다.
- `project`의 상주 메모리는 발행 크기가 아니라 batch 크기(500건, `core/projection_stream.py`가 소유)에
  비례한다. 잠금은 manifest·구성원 행 전체를 한 transaction에서 먼저 잡고 payload만 batch로 읽어
  투영·검증·기록하며, 발행(activate)은 여전히 마지막에 한 번이라 어느 batch에서 실패해도 공개되는 것은
  없다. `project`·`marts` container는 `resources.requests/limits.memory`(1Gi/2Gi)를 명시해 pod 하나가
  노드(allocatable 약 12 GiB)를 독점하지 못하게 한다(2026-09-07 16,410건 창 project pod SystemOOM 실측,
  EAT-94). 한도 존재는 `infra/tests/test_workflow_contract.py`가 검사한다.
- `withParam` fan-out 폭은 workflow 전체 `parallelism`으로 클러스터 용량 아래에 묶는다. 발견 건수만큼
  pod를 한꺼번에 띄우면 단일 노드의 pod 상한과 DB 연결을 소진한다(2026-09-05 첫 backfill에서 실측,
  [수집 cutover와 첫 backfill](../evidence/collection/2026-09-06-collection-cutover-first-backfill.md)).
  source semaphore는 소스 보호, `parallelism`은 클러스터 보호이며 서로 대체하지 않는다. fan-out
  단위가 chunk가 된 뒤에도 이 둘은 그대로다(§2.3).
- workflow timeout/retry/schedule 값은 단위가 붙은 config와 명명한 duration factory에서만 만들며,
  calendar 기간과 elapsed timeout을 같은 숫자로 취급하지 않는다.
- run/observation/publication timestamp는 UTC absolute instant로 기록하고 source 지역 시각은 IANA zone을
  명시해 해석한다. container의 local timezone이나 수동 offset에 의미를 맡기지 않는다.

exit category와 exit code:

| category | exit code | 재시도 | replay 적격 | 의미 |
|---|---|---|---|---|
| `TRANSIENT_NETWORK` | 69 | CLI 안에서 이미 소진 | 예 | 응답이 오지 않은 연결/timeout, warmup 5xx |
| `SOURCE_THROTTLED` | 75 | workflow 중단, 운영 확인 | 예 | 429/차단 징후 |
| `SOURCE_CONTRACT` | 76 | 재시도 금지 | 예 | schema/TOT_CNT/불변식 위반, 소진 후에도 남은 endpoint 5xx |
| `DATA_QUARANTINED` | 65 | normalize chunk는 0으로 끝나고 `validate`가 이 category로 닫음 | 예 | 파싱 불가/미지원 코드 |
| `CONFIGURATION` | 64 | 재시도 금지 | 아니오 | secret/endpoint/argument 오류 |
| `INTERRUPTED` | 없음 | 운영자가 `fail-release`로 닫거나 다음 회차가 끊긴 정시 회차를 닫을 때(ADR 0135) | 예(받은 관측만) | OOM·중단·노드 유실로 결론 없이 끝난 실행. 다음 회차가 닫은 정시 회차에는 run이 열린 채 exit 69·64로 끝난 `capture`도 섞인다 |

이 표의 category 이름은 프로세스 exit code와 `ingest.run.failure_category`·
`ingest.source_release.failure_category`에 같은 문자열로 남으며, 권위는
`apps/dataplane/src/eatbid/failures/categories.py` 하나다. 실패한 실행을 pod 종료 코드로 보든 run
표로 보든 같은 원인을 읽어야 하므로 예외→category 분류도 그 모듈이 소유한다. 검증 시각 없이 닫힌
실패(`TRANSIENT_NETWORK`·`SOURCE_THROTTLED`·`SOURCE_CONTRACT`·`DATA_QUARANTINED`)는 보존된 raw만
남기므로 `replay`로 복구하며, 이미 검증을 통과한 뒤의 `PROJECTION_CONTRACT`는 얼린 publication을
유지해야 해서 부분 topology를 허용하지 않는다. `INTERRUPTED`는 `PROJECTION_CONTRACT`처럼 프로세스
종료 어휘가 아니라 저장된 상태에만 쓰이며, 결론 없이 끝난 release를 닫을 때 exit code가
말해 주지 않는 원인을 그대로 적기 위한 이름이다.

`TRANSIENT_NETWORK`가 나왔다는 것은 상한까지 다시 보내고도 응답이 없었다는 뜻이므로 같은 실행을
자동으로 또 돌리지 않는다. 운영자가 실패한 chunk만 `argo retry`로 다시 돌리는 절차는
[collection-runbook.md](../operations/collection-runbook.md) §4다. 결론 없이 끝난 release는 곧바로
`failed`가 되지 않고 `planned`로 남는데, 그것은 "아직 이어서 할 수 있음"의 정당한 상태다. 닫는 길은
둘이다. 백필은 운영자가 `fail-release`로 포기를 명시한다(EAT-122). 정시 회차는 같은 모드의 더 늦은
회차가 봉인되면 이어 갈 이유가 없어지므로, 그 회차의 `validate`가 30분 넘게 멎은 앞 회차를 닫는다
(ADR 0135). 어느 쪽이든 `running` run도 같은 category로 닫힌다(ADR 0025의 `planned → failed` 전이). endpoint 응답은 status와 무관하게 raw로 보존하므로 재시도 후에도
5xx가 남으면 그 관측을 남기고 `SOURCE_CONTRACT`로 닫는다. 몇 번째 시도에서 응답을 받았는지는 해석이
아니라 관측이라 `ingest.request_unit.attempt_count`(기본값 1)에 남겨 성공한 실행에서도 소스
불안정을 사후에 셀 수 있게 한다.

## 4. 발행 트랜잭션

1. workflow 시작 시 `ingest.run`과 request unit 계획을 만든다.
2. 응답을 R2에 성공적으로 기록한 뒤 observation을 완료한다.
3. normalize 결과는 아직 공개되지 않은 staging 상태로 둔다.
4. completeness와 도메인 불변식을 전부 통과하면 publication ID를 만든다. 레코드 범위의 위반은 그 레코드만
   제외 원장(`ingest.publication_exclusion`)에 적고 뺄 수 있으며, 창 전체 결함이나 발행당 상한을 넘는 제외는
   발행 전체를 막는다(ADR 0061). 원장에 없는 결손은 발행을 통과하지 못한다.
5. 짧은 DB transaction에서 core revision과 active publication 포인터를 전환한다.
6. 열린 공고를 읽는 발행이면 스냅샷 mart를 새 build ID로 생성·검증한 뒤 active build를 전환한다. 과거 기록 mart는
   예약 `history-marts`가 최신 발행까지 한 번에 같은 절차로 만든다(ADR 0060).
7. 끝에서 source-to-core 지연, 건수, quarantine, mart freshness를 검증한다.

**"영향 범위"는 어느 행을 고칠지가 아니라 어느 mart를 통째로 다시 만들지의 문제다.** 발행 뒤에는 run
mode가 그 범위를 정하고(poll-open·daily-reconcile만 오늘 화면의 스냅샷), 과거 기록 mart는 예약이 최신 발행을
따라 고른다(ADR 0060). mart 안에서는 전량을 새 build로 다시 만든다. 행 단위 증분은 "이전 build에서 무엇을
물려받았는가"라는 상태를 하나 더 만들고, 실측이 전량 재빌드를 감당한다
([규모 실측](../evidence/mart/2026-09-06-mart-build-sizing.md), [ADR 0034](../adr/0034-mart-build-identity-and-atomic-activation.md)).

전환은 이전 active를 `superseded`로, 새 `verified`를 `active`로 바꾸는 한 트랜잭션이며 런타임 DDL이
없다. 동시 전환은 두 번째가 partial unique index 위반으로 끊긴다. 활성 build가 아직 없는 상태는
오류가 아니라 빈 목록이다.

실패 실행은 진단을 위해 남지만 현재 공개 상태를 부분적으로 덮어쓰지 않는다. mart 표에 대한 쓰기는
`building` 상태의 build에만 허용되므로 활성 build의 행을 고치는 것이 물리적으로 불가능하다.

## 5. GitOps와 이미지 공급망

```text
GitHub monorepo
  ├─ CI: lint/test/build/migration validation
  ├─ GHCR: web, server, dataplane immutable images
  └─ GitOps manifests: exact image digest + Git SHA
         │
         ▼
      Argo CD
  ├─ platform application: CRDs/controllers/storage primitives
  └─ product application: web/server/migration/workflow templates/schedules
```

- web/server/dataplane은 한 커밋의 Git SHA를 공유한다.
- dataplane은 같은 Dockerfile·같은 커밋에서 꼴 둘을 만든다. 기본 꼴은 Alpine이고 수집·투영·mart를 돌린다. `learn` 꼴은
  glibc 바탕(distroless `cc-debian13` + uv가 받는 standalone 파이썬)에 `learn` 의존성 그룹(CPU torch)을 더해 학습 맞춤
  학습만 돌린다. PyTorch는 musl 휠을 내지 않고, 10분마다 도는 수집 파드까지 약 1GB 더 큰 이미지를 받게 하지 않으려는
  것이다([ADR 0076](../adr/0076-learned-pick-as-recommended-amount-engine.md) 결정 5와 2026-12-06 실측 보완). 두 꼴 모두 같은
  레인·Trivy·서명을 거친다(matrix 이름 `dataplane-learn`, 이미지 `eatbid-dataplane-learn`). `learn` 꼴에는 셸이 없어 그 꼴로
  도는 template은 exec 형식 command로 쓴다. 첫 소비자 `learned-pick-train-model`(#284)과 함께 dev·prod overlay가
`eatbid-dataplane-learn` digest를 고정하고, 릴리스 승격과 dev 레인이 다섯 이미지의 digest를 함께 쓴다.
- `BUILD_SHA`는 그 release commit(소문자 hex 40자)이며 64자 hex도 받는다. 세 이미지와 dataplane
  CLI·run ledger가 같은 계약을 쓴다([`ARCH-DELIVERY.md`](../ARCH-DELIVERY.md) §3). 원본 객체
  해시(content sha256)는 의미가 다른 값이므로 64자 계약을 따로 유지한다.
- 환경에서 mutable `latest`를 쓰지 않고 digest로 고정한다.
- migration은 동일 커밋에서 만든 image를 Argo CD Sync hook 또는 동등한 단일 실행 Job으로
  적용하며 timeout과 실패 상태를 가진다.
- 런타임 역할의 권한도 저장소가 소유한다. `infra/base/db-provisioning.sql` 하나가 권위이고
  hook Job이 migration 뒤·앱 앞 sync-wave에서 멱등하게 적용한다. 역할 생성과 비밀번호만 사람 단계로
  남으며, 사람이 psql로 넣은 GRANT는 다음 sync에 이 파일의 상태로 되돌아간다.
- 애플리케이션은 기대 schema migration/version을 시작 시 확인한다.
- **`core.bid_submission`의 연도 파티션을 더하는 것도 migration lane이다.** 개찰 연도 range 파티션은
  운영 작업이 아니라 DDL이므로 `packages/db`의 새 마이그레이션 하나가 `DETACH DEFAULT` → 연도 파티션
  생성 → 행 이동 → `ATTACH DEFAULT`를 한 트랜잭션에서 수행한다. `DEFAULT` 파티션에 해당 연도 행이
  하나라도 있으면 PostgreSQL이 단순 `CREATE TABLE ... PARTITION OF`를 거부하므로 그 순서를 문서가
  아니라 마이그레이션 파일이 소유한다
  ([ADR 0033](../adr/0033-bid-submission-partitioning-and-supplier-core.md) §3). 파티션 자식도 `core`
  스키마의 관계이므로 `infra/base/db-provisioning.sql`의 default privileges가 함께 따라오는지
  같은 변경에서 확인한다.
- Workflow CRD/controller 같은 플랫폼 수명주기와 제품 배포를 별도 Argo CD application으로 둔다.
- 초기에는 Argo Events, 내장 MinIO, 별도 workflow archive DB를 추가하지 않는다.

### 5.1 push에서 배포까지의 연결 (2026-09-02 확정)

```text
pull request
  → validate.yml   architecture check · test · build · Playwright (읽기 전용, 발행 권한 없음)
  → 초록이어야 main에 병합된다. 병합 판정은 여기 하나뿐이다(ADR 0050).

release/v<semver> annotated tag push
  → build.yml preflight   tag가 annotated이고 peel한 commit이 현재 origin/main HEAD인지 확인
  → build.yml test/build  image 4종 build · scan · GHCR push · cosign sign/attest/verify
  → build.yml promote     main을 checkout해 release commit인지 확인한 뒤
                          digest를 infra/envs/prod/kustomization.yaml에 커밋하고 deploy/prod로 옮김
  → Argo CD               deploy/prod의 infra/envs/prod를 동기화

main 병합
  → dev-image.yml build   image 4종 build · GHCR push(main-<sha>, 서명 없음)
  → dev-image.yml promote digest를 infra/envs/dev/kustomization.yaml에 커밋하고 deploy/dev로 옮김
  → Argo CD               deploy/dev의 infra/envs/dev를 동기화
```

- **환경은 둘이고 레인도 둘이다**([ADR 0051](../adr/0051-dev-overlay-and-unsigned-main-image-lane.md)).
  공통 manifest는 `infra/base`가 소유하고 `infra/envs/{prod,dev}`는 값만 다르다. prod는 서명된 release
  태그가 움직이고 dev는 main 병합이 움직인다. 두 레인은 서로의 overlay 파일을 건드리지 않는다.
- **dev는 eaT를 부르지 않는다.** 소스에 붙는 클러스터는 하나뿐이어야 하므로 dev overlay가 CronWorkflow
  전부를 suspend한다. 백업과 감시까지 멈추는 이유는 알림 방이 하나라서 dev가 울리면 운영 알림과 섞이기
  때문이다.
- **경로 전환은 두 단계였다.** Argo CD Application이 `prune: true`로 옛 `infra/product`를 보고 있어서
  경로를 한 번에 옮기면 Argo가 "선언된 것이 없다"로 읽고 운영 리소스를 지운다. 그래서 v0.1.33까지
  `infra/product`를 `infra/envs/prod`의 별칭으로 남겨 두 경로가 같은 것을 렌더하게 했고, 2026-09-16에
  Application을 `infra/envs/prod`로 바꾼 뒤(diff는 path 한 줄, prune 0) 별칭을 지웠다. 같은 함정을 다시
  만들지 않도록 `infra/tests/test_env_overlays.py`가 별칭이 없음을 지킨다.

- **병합은 자동으로 릴리스된다. 마이그레이션은 추가만 하는 것만 함께 나간다(ADR 0081·0091).** `release-on-merge.yml`이
  `main` 병합마다 판정한다.
  - 그 tree의 검증 증거가 있고, 직전 릴리스 태그 이후 새로 더한 `migration.sql`이 모두 자동 반영 가능한 모양이면 다음
    patch 태그를 만들고 그 태그 ref에서 `build.yml`을 `workflow_dispatch`로 부른다. 모양 판정은
    `tools/agent-workflow/migration-safety.mjs`가 PostgreSQL 실제 파서(`libpg-query`)의 AST로 소유한다. 새 객체, 새 표에 대한
    모든 것, 기존 표에 열 더하기(상수·`now()` 기본값), `NOT VALID` 제약, 같은 이름·같은 종류의 제약 교체와 view 다시 만들기,
    작은 표(`app`·`monitoring`과 적어 둔 기준 표)의 훑기는 자동이다. 모르는 문장·하위 명령은 사람에게 간다.
  - 지우기·이름 바꾸기·타입 바꾸기·행 고치기·큰 표 훑기·판정할 수 없는 문장이 있거나, 이미 릴리스된 `migration.sql`을 고쳤거나,
    검증 증거가 없으면 issue "자동 릴리스 보류: 사람이 릴리스할 병합이 있다"에 문장별 이유를 남기고 멈춘다. 사람은 아래 "사람이
    내는 마이그레이션 릴리스" 절차대로 `pnpm workflow:tag -- vX.Y.Z`로 그 릴리스를 낸다. 누적 변경을 보므로 그 뒤 병합도 함께
    멈췄다가 그 태그 뒤부터 다시 돈다.
  - 저장소 변수 `EATBID_AUTO_RELEASE=off`로 전부, `EATBID_AUTO_RELEASE_MIGRATIONS=off`로 마이그레이션이 든 병합만 끌 수 있다.
  - 반영 뒤에는 build.yml `verify-production`이 공개 주소에서 서버 응답 헤더 `x-eatbid-build`가 릴리스 커밋이 될
    때까지 기다린다. 마감은 25분이고, 이 승격 직전 운영 릴리스 이후 마이그레이션이 바뀐 릴리스는 migration Job의 잠금
    재시도를 품도록 85분이다(직전 태그가 아니라 운영 릴리스와 비교한다 — 운영에 안 나간 태그를 건너뛰는 일이 있다, #1226).
    운영 릴리스를 모르면 85분이다. 그다음 주요 화면·API의 응답 코드와 3초 예산을 잰다. 실패하면 issue "배포 후 확인 실패: 운영 응답이 기대와
    다르다"에 쌓이고, 자동으로 되돌리지 않는다(ADR 0086). 로그인한 화면의 속도는 이 job이 아니라 예약 `eatbid-speed-probe`가 잰다(§8.3, ADR 0153).
  - delivery 계약 시험·Argo 엄격 lint·Trivy 스캔은 바뀐 경로에 따라 PR CI에서도 돈다. 릴리스 빌드에서도 그대로 돈다(ADR 0086).

  promote는 태그 커밋이 `main`의 조상이고 `deploy/prod`가 가리키는 릴리스보다 옛것이 아닐 때 승격한다. 그래서 빌드
  중 병합이 발행을 버리지 않는다(v0.1.30 사고의 옛 guard "main HEAD와 같다"를 대체). 빌드는 저장소 전체에서 한 번에
  하나씩 돈다. cosign 서명·attest는 GitHub OIDC 일시 장애에, 이미지 push는 레지스트리 일시 오류에 세 번까지 스스로 다시
  시도한다(v0.1.342 ghcr.io `EOF`, #1226).
  - 먼저 불린 옛 빌드가 새 빌드로 바뀌지 않고 새 빌드 뒤에 돌기도 한다(2026-12-20 v0.1.340은 17:23에 불렸지만 17:42에 불린
    341이 먼저 돌아, 340은 promote와 확장 게시에서 빨갛게 끝났다). 그래서 preflight가 `deploy/prod`의 릴리스가 이 릴리스를 품은 더 새 릴리스인지 보고,
    그렇다면(`superseded`) 시험·빌드·확장 게시·승격을 건너뛰어 회차를 성공으로 끝낸다. 내용은 이미 운영에 있으므로 잃는 것이 없다.
    한 번에 하나씩 도는 빌드라 이 판정과 promote 사이에 다른 승격이 끼지 않고, 조회가 실패하면 건너뛰지 않고 promote의 거절에 맡긴다.
    확장 스토어 제출도 더 높은 태그가 이미 extension-release를 돌았으면 건너뛴다(스토어는 버전을 거꾸로 받지 않는다).
  - superseded 판정은 preflight 첫 시도의 값이다. 실패한 회차를 다시 돌릴 때 `gh run rerun --failed`로 실패한 job만 돌리면
    그사이 더 새 릴리스가 승격됐어도 다시 빌드하고 promote가 거절한다. 전체를 다시 돌리면(`gh run rerun`) preflight가 다시 판정한다.
  - 옛 태그를 롤백할 셈으로 다시 불러도 운영은 되돌아가지 않는다. 회차는 superseded로 건너뛰고 초록으로 끝나며 그 까닭을
    notice로 남긴다. 롤백은 되돌리는 PR로 한다(ADR 0081 결정 4). `trial` 계정을 모르는 버전으로 되돌릴 때는 먼저
    [체험 계정을 모든 자리에서 뺀다](../operations/trial-account.md#4-롤백하거나-그만-쓸-때).
- **태그는 검증된 커밋에만 붙는다.** PR 검사가 초록이어도 병합 커밋의 `main` 회차는 따로 돌고, v0.1.36은 그
  회차가 실패로 끝난 2분 뒤에 태그됐다(main은 9월 11일부터 빨간 채로 v0.1.33~36이 나갔다). 그래서
  `workflow:tag`는 `origin/main` HEAD의 tree를 초록으로 검증한 `validate.yml` 회차가 있을 때만 태그를 만든다. main
  회차뿐 아니라, 같은 tree이고 병합 직전 main을 품은 병합된 PR head의 회차도 증거가 된다. 그래서 병합 직후 main
  회차를 기다리지 않는다. 쓰인 증거는 태그 메시지에 남고, 태그 빌드의 `test` job은 같은 증거가 있으면 validate와
  겹치는 시험을 건너뛴다(ADR 0080). 장애를 고치는 배포까지 막으면 안 되므로 `--hotfix "<사유>"`를 주면 통과하되,
  사유가 annotated tag 메시지에 남는다(EAT-242). 증거가 없는 hotfix 태그는 빌드에서 시험 전부를 돈다.
- **마이그레이션은 잠금을 다시 시도하므로 동기화 시각을 고르지 않는다(ADR 0091, #535).** v0.1.64~66이 세 번 되감긴
  사고(2026-10-07)의 원인은 migration Job이 잠금을 한 번만 시도한 것이었다. 백업(pg_dump, 매시 :05부터 약 31분)이 모든 표에
  ACCESS SHARE를 쥐는 동안 ALTER가 실패했고, Drizzle이 대기 마이그레이션을 한 트랜잭션으로 적용하므로 같이 대기하던 것까지
  모두 되감겼다.
  - 지금은 `packages/db/src/lock-retry.ts`가 시도당 `lock_timeout` 2초로 시도한다. 55P03이면 되감고 30초 쉰 뒤 처음부터 다시
    한다. 첫 시도부터 55분(최대 120회)까지 계속한다. 잠금이 아닌 오류는 다시 하지 않는다. 첫 시도가 막힌 뒤에는 pg_dump
    세션(`application_name = 'pg_dump'`)이 표 잠금을 쥐는 동안 시도를 미룬다(`migration_deferred`). 백업 중의 시도는 확실히
    실패하면서 앱 질의만 줄 세우기 때문이다. ADR 0085(CloudNativePG)로 pg_dump가 없어지면 이 대기 단계를 걷어 낸다. Job 시한은 65분이고, Argo CD는 sync
    시한이 없어(`controller.sync.timeout.seconds` 기본 0) 그동안 wave 2·3을 미룬다. 55분인 이유는 둘이다. 백업이 시작한 직후에
    동기화돼도 백업이 끝날 때까지 기다리고, 과거 기록 mart(07·12·16·20시 :40, 최장 13~15분 거래)가 바로 이어져도 기다린다.
    그러면서 다음 백업 전에 끝난다.
  - 시도마다 Job 로그에 JSON 한 줄이 남는다. `migration_lock_retry`(warn, 몇 번째·경과·마감)와 `migration_lock_timeout`(막은
    세션의 pid·application_name·거래 나이·질의 머리)이 쌓이고, 성공하면 `migration_lock_acquired`, 마감에 닿으면
    `migration_lock_retry_exhausted`(error)로 끝난다. 실패하면 트랜잭션이 통째로 되감겨 DB는 옛 스키마 그대로이고 server·web은
    옛 버전으로 남는다. Argo 자동 동기화는 같은 커밋에서 실패한 sync를 다시 하지 않으므로 다음 릴리스나 사람의 동기화가 다시 시도한다.
  - auto-sync를 끄거나 빈틈을 기다리지 않는다. 평일 정시 수집(08~19시) 회피도 없앴다. 수집 거래는 가장 긴 정시 반영이 2.7~4.7분이고,
    백필·재처리 반영은 ADR 0084 2단계로 수 초 묶음이 됐다. dataplane·server에는 짧은 `lock_timeout`이 없어, 재시도하는 ALTER
    뒤에 2초 줄을 서도 늦어질 뿐 실패하지 않는다. 2026-12-24부터 정시 수집이 24시간 돌아 수집이 쉬는 빈틈은 없다(ADR 0133). 백업·mart 시각에는 ADR 0087(PR #367)의 deny sync window가 동기화 시작 자체를
    미룬다. 창이 없어도 재시도가 기다린다.
  - 예약을 멈춰야 하면 `suspend: true`를 커밋한다(ADR 0084 결정 5). kubectl로 바꾼 suspend는 다음 동기화가 git 값으로
    되돌리며, 그것이 정상 동작이다(`ignoreDifferences`를 두지 않는다). 이 커밋은 마이그레이션 뒤의 wave에서 적용되므로
    마이그레이션보다 먼저 멈춰야 하면 마이그레이션이 없는 릴리스로 먼저 낸다(ADR 0150).
- **운영 시험 기록으로 내는 마이그레이션 릴리스(ADR 0130).** 판정기가 잠금·훑기로 판정한 문장(큰 표의 색인·제약 추가·제약 확인·
  `SET NOT NULL`, 표를 다시 쓰는 열, 큰 표를 읽어 넣기)은 저장소의 운영 시험 기록 `packages/db/migration-rehearsals/<폴더>.json`이
  지금 SQL의 해시와 맞고, 한 릴리스에서 푸는 기록의 문장 실행 시간 합이 2초(migration Job의 시도당 `lock_timeout`) 이하이면 자동
  릴리스가 함께 낸다. 판정은 그 릴리스 커밋의 tree만 읽는다.
  - 기록은 병합 전에 PR에 담는다. PR CI의 `운영 마이그레이션 시험 증거`가 기록 없는 PR을 막는다. 절차와 명령은
    [main-authority-cutover.md](../operations/main-authority-cutover.md) §8이다.
  - 기록 없이 들어와 보류됐으면, 운영에서 시험하고 기록을 더하는 PR을 낸다. 그 PR의 병합이 자동 릴리스를 다시 돌려 직전 태그 이후
    변경을 모두 낸다. 사람 태그나 workflow 수동 실행은 필요 없다.
- **사람이 내는 마이그레이션 릴리스.** 기록이 재지 못하는 위험이 있는 문장(지우기·이름이나 타입 바꾸기·행 고치기·권한 회수·판정
  불가·이미 릴리스된 마이그레이션 고치기)과 문턱을 넘는 잠금·훑기는 기록이 있어도 사람이 낸다(ADR 0130 결정 2).
  - 태그 전에 대기 마이그레이션 SQL을 운영 DB에서 `begin; set local lock_timeout = '2s'; set local role eatbid_migrator; …;
    rollback;`으로 돌려 본다(`pnpm workflow:migration-rehearsal -- script <폴더…>`가 이 스크립트를 만들고, 시험이 운영 표를 오래 막지
    않게 문장마다 `statement_timeout` 10초를 건다. 긴 문장을 재려면 `--statement-timeout`으로 늘려 사용자가 적은 시각에 돌린다). 권한·소유자 오류가
    없는지, 큰 표 훑기가 몇 초 걸리는지 잰다. CI의 일회용 DB는 운영의 소유자·크기·잠금을 재현하지 못한다. 레거시 public 표는
    소유자가 database 소유자 `eatbid`여서 migrator가 지울 수 없었는데, CI에는 그 표가 없었다.
  - 큰 표 훑기가 앱을 오래 막으면 나눠 낸다. 제약은 `NOT VALID`로 더하고 `VALIDATE CONSTRAINT`를 따로 낸다. backfill은
    마이그레이션 밖에서 나눠 한다. 지우기는 옛 server가 더 쓰지 않는 릴리스 다음에 낸다(expand–contract).
  - 그다음 `pnpm workflow:tag -- vX.Y.Z`로 태그한다. 동기화 시각은 고르지 않아도 된다. 같은 migration Job이 잠금을 다시 시도한다.
    다만 큰 표를 훑는 동안 앱이 막히는 것은 재시도가 줄이지 못하므로, 그런 릴리스는 사용자가 적은 시각에 태그한다.
  - 적용 순서는 wave 0(postgres·Secret·ConfigMap 등) → 1(migration) → 2(db-provisioning) →
    3(server·web·`WorkflowTemplate`·`CronWorkflow`)이다([ADR 0150](../adr/0150-argo-workflow-objects-sync-after-migration.md)).
    새 dataplane 이미지는 server·web처럼 마이그레이션과 권한 부여 뒤에 선다. 그 전까지 예약 작업은 옛 템플릿과 옛 이미지로
    돌므로 옛 server·dataplane이 새 schema를 잠깐 본다. wave 0의 ConfigMap·Secret·RBAC에서 항목을 지우는 변경은 옛 템플릿이
    아직 읽는지 확인한다. 열을 더할 때는 그 이름이
    기존 쿼리의 `t.*`와 같은 이름 별칭과 겹치지 않는지 확인한다(겹치면 모호성 오류).
  - postgres Deployment는 `Recreate`다. RollingUpdate는 새 Pod를 먼저 띄워 두 인스턴스가 같은 데이터 디렉터리를
    1분간 함께 썼고 카탈로그 색인이 상했다(`REINDEX SYSTEM`으로 복구). 컨테이너마다 PID·IPC 이름공간이 달라
    postmaster.pid 검사가 이 겹침을 막지 못한다.
- **코드 권위는 `main`, 발행 권위는 tag다.** `main`은 서버가 보호하며 직접 push를 받지 않고 CI가 초록인
  pull request로만 움직인다([ADR 0050](../adr/0050-verification-authority-and-merge-gate.md)). tag가 발행
  권위인 이유는 이제 branch를 못 막아서가 아니라 prod가 매 병합마다 움직이면 안 되기 때문이다. 불변
  annotated tag `release/v<MAJOR>.<MINOR>.<PATCH>`만 build workflow를 시작한다.
- **검증은 질문이 다른 세 고리다.** 작업 중(커밋 훅, 변경 범위)·병합 전(CI, pull request)·릴리스(CI,
  tag). 같은 검사를 두 고리에서 돌리지 않으며, 로컬 push 게이트는 판정자가 아니라 main 직접 push를 먼저
  거절하는 안내다.
- **배포 대상은 `deploy/prod`의 `infra/envs/prod` 하나다.** `infra/base`는 overlay가 참조하는
  기반일 뿐 직접 동기화 대상이 아니다. base만 보면 WorkflowTemplate·CronWorkflow·migration Job·Secret
  참조가 클러스터에 존재하지 않는다.
- **운영이 보는 ref는 `main`이 아니다.** `main`은 서버가 보호해 pull request만 받으므로 릴리스 workflow가
  digest를 거기 쓸 수 없다. digest는 기계가 소유한 `deploy/prod`로 가고 Argo CD가 그것을 본다
  ([ADR 0050](../adr/0050-verification-authority-and-merge-gate.md) 결정 1). 그래서 `main`의
  `infra/envs/prod`를 고쳐도 운영은 즉시 움직이지 않는다. 운영은 릴리스가 `deploy/prod`를 옮길 때만 바뀐다.
  `deploy/prod`는 파생 ref이며 지워져도 릴리스 태그에서 다시 만들 수 있다.
- annotated tag를 push하면 `github.sha`가 commit이 아니라 tag object일 수 있다. image tag, `GIT_SHA`,
  revision label, SLSA `gitCommit`, promotion guard는 모두 preflight가 peel해 낸 commit 하나를 쓴다.
- promote는 `git push origin HEAD:main` normal push다. tag 발행 뒤 `main`이 움직였다면 preflight 비교나
  non-fast-forward에서 멈추고, promote commit 자체는 tag가 아니므로 다시 빌드를 시작하지 않는다.
- 비밀값은 Infisical이 소유하고 클러스터는 사본을 받는다. `infra/base/secrets.yaml`의 InfisicalSecret이
  경로와 Secret 이름만 선언하며 값은 저장소에 들어가지 않는다. operator 자신의 universal auth 자격증명만
  클러스터에 수동으로 두고 같은 값을 `prod:/platform/kubernetes`에 복구용으로 보관한다.
- repository manifest 변경과 live cluster apply는 서로 다른 단계다. `infra/argocd/prod.application.yaml`을
  커밋해도 클러스터의 Application은 그대로이며, 실제 전환은 별도 승인 뒤 `kubectl apply`로 이뤄진다.
  절차는 [main-authority-cutover.md](../operations/main-authority-cutover.md)를 따른다.

### 5.2 환경 둘과 이미지 레인 둘 (ADR 0051, 실행 중)

[ADR 0051](../adr/0051-dev-overlay-and-unsigned-main-image-lane.md)이 결정한 모양이다. 아래 표의 dev 열은
아직 서 있지 않으며 실행은 EAT-128·EAT-130이 소유한다.

| | dev | prod |
|---|---|---|
| manifest | `infra/envs/dev` | `infra/envs/prod` |
| 무엇이 이미지를 만드나 | `main` 병합 | annotated tag `release/v*` |
| 이미지 태그 | `main-<sha>` | `v<semver>` |
| 서명·증명 | 없음 | cosign + SLSA |
| 수집 CronWorkflow | suspend | 동작 |
| 데이터 | prod 덤프 첫 채움 + R2 replay | 실제 수집 |
| 공개 주소 | `dev.eatbid.net` | `eatbid.net` |

- 공통 manifest는 `infra/base`가 소유하고 환경은 overlay의 **값만** 다르다. 애플리케이션 코드와 workflow
  정의에 환경 분기를 만들지 않는다([ADR 0046](../adr/0046-telemetry-wire-correlation-and-alert-origin.md)
  결정 2와 같은 규칙이다).
- 두 레인은 서로의 overlay 파일을 건드리지 않는다. dev overlay의 digest 커밋은 CI를 다시 돌리지 않고,
  cosign identity regexp는 tag 레인에만 둔다.
- dev는 eaT를 부르지 않는다. 한 소스에 붙는 클러스터는 하나뿐이다.
- local은 환경이 아니라 개발자의 기계이며 dev의 DB를 본다. staging을 두지 않는다.
- dev가 `main`을 따라가므로 ADR 0050의 `main` 보호가 선행 조건이다. 순서를 바꾸면 dev는 깨진 커밋을 더
  빨리 배포하는 장치가 된다.
## 6. 배포 토폴로지

초기 운영 환경은 이 PC의 Hyper-V VM `eatbid-k3s`에서 도는 단일 노드 k3s다(EAT-50). Docker Desktop의
k3d는 로그인 세션에 묶여 재부팅마다 클러스터가 죽고 그 동안 Argo CD 배포·Argo Workflows 수집·cloudflared
터널이 전부 멈추므로 운영 클러스터로 쓰지 않는다. VM은 호스트 부팅 시 자동 시작되고 k3s는 systemd
서비스다. 생성·부트스트랩·데이터 이전·cutover 절차는 [k3s-hyperv-vm.md](../operations/k3s-hyperv-vm.md)를
따른다. 이 구성은 노드 장애를 견디는 HA가 아니며, 별도 머신으로 갈 때는 VM 이미지를 그대로 옮긴다.

초기 배포 구성:

- `web` Deployment/Service
- `server` Deployment/Service
- `dataplane`은 Argo Workflow pod로만 실행
- PostgreSQL StatefulSet + 명시적 PVC 용량/retention
- R2 외부 bucket
- Argo Workflows controller; UI/server는 기본 비공개 또는 운영자만 접근
- Cloudflare tunnel/ingress는 web/server의 필요한 경로만 공개

Argo Workflows UI, PostgreSQL, metrics endpoint는 공용 인터넷에 직접 노출하지 않는다.

### 6.1 확장은 클러스터 밖에서 돈다 (2026-12-06, ADR 0078)

`apps/extension`은 사용자 PC의 크롬 안에서 돈다. 사장님은 크롬 웹 스토어의 비공개 링크로 설치하고 업데이트는 크롬이 받는다
(ADR 0079). release tag마다 `build.yml` `extension-release`가 직접 설치용 zip(manifest `key` 있음)과 스토어용 zip(`key` 없음)을
GitHub Release에 붙이고, 스토어 비밀값이 있으면 `wxt submit`으로 스토어 zip을 제출한다. Argo CD·GHCR·WorkflowTemplate과 무관하며,
확장이 부르는 곳은 eaT(사용자 세션, 조회만)와 Server public API뿐이다.

사이트는 manifest `externally_connectable`로 확장에 말을 건다(ADR 0143). 확장이 있는지 묻기와 eaT에서 공고 열기 둘뿐이고, 이 PC의 크롬 안에서
오가며 Server를 거치지 않는다. 받을 사이트 origin은 확장을 빌드할 때 정한다(`EATBID_EXTENSION_SITE_ORIGIN`, 기본 `https://eatbid.net`).

확장이 Server에 상태를 바꾸는 요청(eaT 관측 남기기 #272, 로그인 연장 #1663)을 보내므로 Server의 Origin 허용 목록(`CORS_ORIGINS`)에 확장 origin이
있다. 확장 id는 manifest 공개 키로 고정돼(`apps/extension/scripts/extension-identity.mjs`) 운영·dev overlay가 같은
`chrome-extension://…` 값 하나를 적는다. 키를 바꾸면 두 overlay와 `infra/tests`를 함께 바꾼다.

## 7. 보안

- 현재 비밀값·버전·접근권한·회전 상태는 Infisical만 권위가 된다. Git에는 값이 아닌 key 계약과
  `SecretStore`/`ExternalSecret` 참조만 둔다. Kubernetes 전달은 ADR 0022의 Kubernetes Auth와
  External Secrets Operator 경계를 따른다.
- source credential, R2 credential, DB role별 credential을 분리하고 최소 권한을 적용한다.
- workflow service account는 필요한 Workflow/Secret/DB/R2 권한만 가진다.
- API는 workspace와 supplier 소유권을 모든 command/query에서 검증한다.
- 로그에 사업자등록번호, credential, 전체 source payload를 기록하지 않는다. 사업자등록번호는 URL과
  path parameter에도 싣지 않는다. 요청 경로는 접근 로그와 referrer에 남기 때문이다.
- 인증 비밀값(세션 서명 key, Google OAuth client id/secret)은 다른 비밀값과 같이 Infisical이 소유하고
  Git에는 key 계약만 둔다. server는 이 값들이 없으면 기동하지 않는다. 없는 값을 기본값으로 채우면
  모든 배포가 같은 서명 key를 쓰게 된다.
- 공고 read는 전부 로그인 뒤에만 열린다(ADR 0032 §12). 그래서 인증을 켜지 않은 배포는 화면이 비어
  보이는 것이 아니라 공유 read까지 503이다. 이것은 미로그인(401)과 구분돼야 하는 별개의 사실이며,
  인증 비밀값이 빠진 배포를 "동작하지만 로그인만 안 되는 상태"로 오해하지 않게 한다.
- 서버가 바깥(Google 토큰 서버)에 연결할 때 주소 하나를 기다리는 시간은 시작할 때 프로세스 전체에 한 번 정한다
  (`platform/network/outbound-connect.ts`). Node 기본값 250ms는 IPv6 길이 없는 운영에서 로그인을 실패시켰다(#1450).
  로그인하지 못하고 돌아온 요청은 로그 이벤트 `sign_in_failed`와 갈래(`cancelled`·`token_exchange`·`state`·`other`)로 센다.
- 세션 확인은 서명된 쿠키 사본으로 60초 동안 저장소를 읽지 않는다. 회수 반영이 그만큼 늦으므로
  세션을 즉시 끊어야 하는 운영 조치는 provider 무효화 호출까지 포함해야 하고, 사본 수명을 바꾸는 것은
  ADR 0032 §12를 고치는 일이다.
- 화면 속도를 재는 점검 세션은 `POST /internal/speed-probe/session`이 클러스터 안의 호출자에게만 내준다(ADR 0151). Ingress가 server로 보내는
  경로는 `/api`뿐이고 호출자는 `EATBID_SPEED_PROBE_TOKEN`을 보내야 한다. 이 값은 다른 인증 비밀값과 달리 없어도 되며, 없으면 이 경로가 없다.
  세션은 만든 지 10분이 지나면 끝나고 읽기만 한다. 만들고 끄는 순서는 [점검 계정 절차](../operations/speed-probe.md)가 소유한다.
- 고객과 같은 화면을 보는 체험 세션은 HTTP 경로가 없다. server 파드 안에서 `dist/platform/auth/trial-session.js`를 실행하면 같은 읽기 전용 10분 세션의 쿠키가
  표준 출력으로 나온다(ADR 0159, [체험 계정 절차](../operations/trial-account.md)).
- 인증·권한 기능의 인수 검증은 운영 PostgreSQL과 `eatbid_api` 역할이 아니라 격리된 일회용
  PostgreSQL에서 한다. 운영 DB에 대고 검증하면 새 migration·역할·권한이 검증 대상이 아니라 사고가 된다.
  fixture는 커밋된 migration과 배포되는 `infra/base/db-provisioning.sql`을 그대로 실행하는
  `apps/server/fixtures/disposable-database.fixture.ts`를 재사용한다.
- raw bucket은 lifecycle/retention 변경을 운영 승인 대상으로 하고 삭제 권한을 일반 ingestor에서 뺀다.

## 8. 관측성과 운영

권위는 [ADR 0046](../adr/0046-telemetry-wire-correlation-and-alert-origin.md)이다. 이 절은 그 결정이
런타임에서 어떤 모양인지만 적는다.

### 8.1 증거는 넷이고 주인이 다르다

| 증거 | 무엇 | 어디 | 수명 |
|---|---|---|---|
| 원본 관측 | eaT 응답 원문 | R2 raw 객체 | 영구, 불변 |
| 업무 사실 | 해석된 공고·투찰·낙찰 | PostgreSQL `ingest`·`core` | 영구, 권위 |
| 실행 흔적 | Argo workflow 로그 | R2 `workflow-logs/` | 파드보다 오래 |
| 런타임 신호 | 애플리케이션 로그·추적·지표 | collector로 내보냄 | 유실 가능한 사본 |

앞의 셋은 이미 자리가 있다. 마지막 하나만 아직 목적지가 없어서 파드가 죽으면 사라진다. 그것을 채우는
것이 EAT-173이다.

### 8.2 규격과 상관 식별자

- 계측 규격은 OpenTelemetry(OTLP)다. web·server·dataplane과 브라우저가 같은 규격으로 내보내고, 저장소
  업체의 SDK를 제품 코드에 직접 심지 않는다.
- 환경별 차이는 collector endpoint 값 하나뿐이다. dev에 별도 관측 스택을 세우지 않는다.
- 프로세스 경계는 W3C `traceparent`로 잇는다. 모든 로그 줄에 `trace_id`와 `build_sha`를 달고, dataplane은
  `run_id`와 `source_release_id`를 더 단다. 사람이 읽고 옮겨 적는 `x-request-id`는 유지한다.
- **run 행이 Argo Workflow 이름을 든다**(`ingest.run.workflow_name`, 2026-09-16 EAT-231). 릴리스 이름은
  workflow uid를, R2 보관 로그는 workflow 이름을, 알림은 `run_id`를 들고 있어 셋을 잇는 물건이 TTL로
  사라지는 Workflow 객체뿐이었다. discover가 `{{workflow.name}}`을 run에 적고, `backfill-progress` 위반의
  detail이 `logs=workflow-logs/<yyyy>/<mm>/<이름>/`을 함께 보낸다. 워크플로 밖에서 만든 run은 NULL이다.

구조화 로그의 최소 필드는 그대로다.

- source request/response count, latency, status
- expected `TOT_CNT` 대비 discovered/captured/published count
- raw write failure, parser failure, quarantine by reason/schema fingerprint
- source-to-raw, raw-to-core, core-to-mart 지연
- workflow duration/retry/failure category
- active publication/build age
- DB storage, connection, slow query, R2 write/read error

### 8.3 알림은 지표가 아니라 기대에서 난다

파이프라인의 진실은 PostgreSQL이고 지표는 파생물이다. 그래서 업무 사실이 걸린 알림과 대시보드는 DB를
읽는다. 지표에서 내면 지표 수집이 멈췄을 때 조용히 정상으로 보인다.

사고는 대부분 예외가 아니라 **조용한 멈춤**이라 로그 수집으로는 안 잡힌다. 명시된 기대를 주기적으로
평가한다. 각 기대는 대상·판정 질의·임계·대응 문서를 갖는다.

| 기대 | 원천 | 상태 |
|---|---|---|
| 실행 중 backfill이 임계 시간 안에 진행했다 | PostgreSQL | 있음 |
| 임계 나이를 넘은 `planned` release가 없다 | PostgreSQL | 있음 |
| 수집이 임계 시간 안에 관측을 남겼다 | PostgreSQL | 있음 |
| 발행이 실패한 달 창이 replay를 기다린다(전진이 건너뛴 창) | PostgreSQL | 있음(ADR 0053, EAT-235·240) |
| 마지막 성공 백업이 임계 시간 안에 있다 | R2 `backup/` 객체 목록 | 있음(EAT-196, `monitoring/backup.py`) |
| 노드와 Argo Application이 정상이고 cron의 최근 회차가 끝까지 갔다 | Kubernetes API | 있음(EAT-196, `monitoring/cluster.py`). Application의 Healthy↔Degraded·Synced 이탈은 이 기대의 열림·해소로 텔레그램에 간다 |
| 원격 `main`의 최신 CI가 초록이다 | GitHub | 있음(EAT-196, `monitoring/github.py`; 2026-09-16 `ci-main-green` 실측) |
| 운영에 도는 image digest가 `deploy/prod`가 가리키는 것과 같다 | Kubernetes API·저장소 | 있음 — 별도 질의가 아니라 Argo CD의 `Synced` 판정을 그대로 받는다(위 Application 기대) |
| 배포한 버전의 화면이 앞 버전보다 느리지 않다 | R2 `monitoring/prod/speed-probe.json` | 있음(ADR 0153, `monitoring/screen_speed.py`). 재지 못한 화면은 느린 화면과 다른 위반으로 알린다. 재는 예약 `eatbid-speed-probe`를 켜기 전에는 파일이 없어 위반도 없다. 이 예약의 파드는 상한이 CPU 2코어·메모리 1GiB이고 우선순위가 가장 낮다 |

배포 image를 보는 줄은 ADR 0046 결정 5의 목록에 없던 것을 더한 것이다. 2026-09-11에 기대 검사 CronWorkflow가 15분마다
실패했는데 원인이 "배포된 image가 그 명령을 모르는 옛 것"이었고, 그 사실을 알아챈 경로가 사람의 조회였다.
저장소와 운영이 벌어진 것 자체가 기대로 표현될 수 있다.

알림의 출처는 둘, 도착지는 하나다. 업무·파이프라인 기대는 클러스터 **안**에서 DB를 읽어 내고, 생존 확인은
클러스터 **밖**에 둔다. 안에 있는 감시는 기계가 죽을 때 함께 죽는다. 생존 확인의 방향은 미는 쪽이다.
밖에서 당기려면 Kubernetes API나 내부 지표를 외부에 열어야 하고 그것은 §7이 금지한다. 같은 회차에서 생긴
위반은 묶어서 한 통으로 보낸다. 그러나 미해결이라고 침묵하지는 않는다 — critical은 60분마다 다시 울리고(밤 23~07시의
소스 보류와 그 때문에 실패한 정시 수집은 아침에 다시 알린다, ADR 0133 결정 4),
나머지는 하루 두 번 상태 보고에 나이와 함께 실린다(ADR 0054 결정 1; "해소까지 반복 안 함"이 2026-09-16
main 5일 방치를 만들었다). 열린 위반과 보낸 통은 `monitoring.violation`·`monitoring.notification` 표에 남아
Grafana와 psql이 같은 것을 읽는다(ADR 0054 결정 2).

운영 알림도 같은 회차, 같은 방으로 간다([ADR 0089](../adr/0089-account-pass-gates-values.md) 결정 10). 위반 회차가 끝난 뒤 `app.operator_event`
(서버가 사업장 등록·이용권 쓰기와 같은 transaction에서 쓴 줄)를 읽어 새 고객은 사건마다 한 통씩 곧바로 보내고, 08:10 KST 자리(상태 보고와
같은 두 시간 유예)에서는 만료 7일 안 계정과 한 시간 넘게 처리하지 않은 새 고객을 한 통으로 묶는다. 원장 kind는 `new_customer`(사건 번호를
`operator_event_id`에 남겨 두 번 보내지 않는다)와 `operator_morning`(하루 한 번)이다. 링크는 `EATBID_PUBLIC_WEB_ORIGIN`의 운영 고객 화면이다.
새 고객 알림은 가입했다는 한 줄과 링크만, 아침 한 통의 새 고객은 곳 수와 링크만 싣는다. 누구인지 알려 주는 값은 싣지 않는다(#1448).
서버는 텔레그램 토큰도 스케줄러도 갖지 않는다. 학습 값 준비 알림은 build 기록(#379)이 생긴 뒤 같은 자리에 더한다.

ADR 0054가 시작값으로 둔 09:03 아침 요약은 2026-09-29(EAT-299)에 **하루 두 번 상태 보고**로 바뀌었다. 위반
목록만 싣던 요약으로는 "지금 괜찮은가"와 "감시가 눈멀었는가"가 구분되지 않았다. 08:10 KST 뒤 첫 회차가
밤사이(전날 20:10~), 20:10 KST 뒤 첫 회차가 오늘 하루(자정~)를 보고하며, 위반이 없어도 보낸다. 구획은 크롤러
(정시 수집 계획·실행·건너뛴 예약·마지막 성공·소요·발행·제외·일괄 대조), 발행(멈춘 발행·백필 달 창 완결·미해소
제외), 백엔드·웹(Deployment 준비·재시작·Service HTTP), DB(노드 디스크 남은 양·DB 크기·마지막 백업), 배포(Argo CD
동기화·이미지 digest), 열린 문제다. 모은 값이 없으면 "확인 못 함"으로 적고 0이나 정상으로 적지 않는다. 원장 kind는 요약의
`digest`를 그대로 이어 쓰고, 보고 시각마다 한 번만 나간다. 이 보고를 위해 감시 ServiceAccount에 `eatbid`
namespace의 Deployment·Pod·PVC 읽기(get·list)를 더했다(`infra/base/workflows/monitoring-rbac.yaml`). 위반 알림도
같은 변경에서 기대 title과 `key=value` 대신 선언된 사람 말(무슨 일·영향·급함)을 앞세우고 내부 key·detail은 맨 아래
한 줄로 내렸다.

2026-12-09(#388)에 보고가 틀린 숫자로 신뢰를 잃어 세 가지를 바꿨다. 정시 수집과 일괄 대조는 `ingest.run`의 행이 아니라
회차(Argo workflow 이름)로 센다 — 회차마다 끝맺는 행과 닫히지 않는 `validated` 행이 함께 남아 행으로 세면 "계획 72회 중
144회, 진행 중 72"가 됐다. DB 구획의 분모는 local-path PVC의 선언 용량(2Gi, 한도가 아님)이 아니라 pgdata가 놓인 노드
파일시스템이며, 그 값은 PVC의 노드 annotation과 observability `victoria-metrics`의 node-exporter 지표에서 읽는다. 지표가
끊기면 그 줄만 "확인 못 함"이고 기대 판정은 여전히 PostgreSQL에 직접 묻는다(ADR 0046 결정 4). 열린 문제는 같은 기대끼리
한 줄로 묶고, normal 위반의 급함 문장은 열린 기간에 따라 "오늘 안에 → 며칠째 그대로 → 일주일 넘게 그대로(저절로 풀리지
않음)"로 바뀐다.

### 8.4 교체 가능한 자리

아래는 이 시점의 선택이며 ADR을 바꾸지 않고 갈아끼운다. 갈아끼우기 쉽다는 사실 자체가 §8.2의 목적이다.

| 자리 | 이 시점의 선택 | 상태 (2026-09-16) |
|---|---|---|
| 로그·지표·추적 저장 | OpenObserve(단일 바이너리, R2 `eatbid-lake/openobserve/`, 보존 14일) — `infra/platform/openobserve.application.yaml` | 켜짐. eatbid namespace 파드의 stdout을 fluent-bit DaemonSet이 `k8s` 스트림으로 보낸다(`fluent-bit.application.yaml`). UI는 `/internal/o2` |
| 대시보드 | Grafana(grafana-community chart, PostgreSQL을 `eatbid_grafana` 읽기 역할로 직접 datasource) — `grafana.application.yaml` | 켜짐. `monitoring.round`의 아홉 열을 그리는 대시보드 하나를 `infra/base/observability/`가 provisioning한다. UI는 `/internal/grafana` |
| 회차 지표 | `monitoring.round`(check-expectations가 회차당 한 행, EAT-227) | 켜짐(v0.1.34) |
| 프론트 오류 분류 | Sentry SaaS — `@sentry/nextjs`는 빌드 시점 wrapper라 값 셋(`NEXT_PUBLIC_SENTRY_ORG/PROJECT/DSN`)은 manifest env가 아니라 릴리스 빌드 인자로 들어간다 | 계정과 값 대기 |

대시보드는 감시가 아니다. 사람이 볼 때만 값을 하므로 §8.3의 기대·알림과 클러스터 밖 심장박동(EAT-171)이
먼저 동작한 뒤에 켰다. 관측 화면 셋은 모두 `internal-allowlist` 뒤라 밖에서 열리지 않고(ADR 0012),
자격은 InfisicalSecret `eatbid-observability` 하나다. Prometheus·Loki·Tempo 스택을 고르지 않은 이유는
12GB 단일 노드에서 DB와 메모리를 다투기 때문이며, 그 규모가 증명되면 이 표의 자리만 갈아끼운다.

## 9. 백업과 복구

- R2 raw: content hash로 무결성을 검사한다. R2는 S3 버전 보관·Object Lock을 지원하지 않으므로 삭제 보호는 접두사별 bucket lock으로 하자는 안이 [ADR 0103](../adr/0103-single-host-operations-baseline-before-customers.md)(Proposed) 결정 4다.
- PostgreSQL: 매시간 `pg_dump` full backup을 R2 `backup/postgres/`에 둔다(2026-09-10, EAT-127, 절차는
  [`backup-and-restore.md`](../operations/backup-and-restore.md)). WAL/증분은 CloudNativePG 전환과 함께 둔다. 전환안은
  [ADR 0085](../adr/0085-postgres-on-cloudnativepg.md)(Proposed)이며, 매시 덤프가 마이그레이션과 잠금으로 부딪히는
  문제와 특정 시점 복구 부재를 단일 노드 그대로 푸는 것이 목적이다.
  덤프는 노드 디스크를 거치지 않고 파이프로 R2에 바로 흘려보낸다. 덤프를 노드에 먼저 쓰면 DB가 커질수록 노드
  여유가 퇴거 기준 밑으로 내려가 백업이 Postgres를 쫓아낸다(2026-10-01~07, EAT-301). 노드 디스크 자체는 DB 크기를
  따라 늘려야 하는 별개의 한계다.
- `app` 사용자 상태는 raw로 재생성할 수 없으므로 최우선 복구 대상이다.
- `app`: 전체 백업과 따로 `eatbid-db-app-copy` CronWorkflow가 5분마다 R2 `backup/postgres/app/`에 복사한다(#1619, ADR 0103
  결정 4). `app` 덤프와, `app`이 가리키는 내부 ID의 외부 식별자 대응표를 같은 snapshot에서 묶는다. 감시는 마지막 사본이 20분을
  넘으면 알린다.
- `core`는 raw+version으로 재구성 가능하지만 복구시간 단축을 위해 DB backup에도 포함한다.
- `mart`는 DB 복구 후 재생성 가능하다.
- restore drill은 새 namespace/임시 DB에서 수행하고 실제 query/count/freshness 검증까지 완료한다.

초기 복구 목표는 **사용자 상태 RPO 5분 이내, 핵심 서비스 RTO 4시간 이내**다. 사용자 상태는 5분 `app` 사본으로,
나머지는 매시간 덤프(1시간)로 충족하고, RTO는 R2에서 새 클러스터를 세우는 재해 복구 절차(EAT-131)가 리허설로 증명하기 전까지
목표로 표시한다.

## 10. 도입 순서와 보류 스택

지금 도입:

- Argo Workflows, R2 raw, PostgreSQL, Drizzle migrations
- Python `uv`, Pydantic, Ruff, Pyright, pytest
- 구조화 로그, `pg_trgm`, Infisical 로컬 주입 계약, run/correlation ID
- OpenTelemetry 계측과 W3C trace context, 기대 기반 알림(§8.2·§8.3)
- Kubernetes Auth + External Secrets Operator는 실제 workload 전환 issue에서 도입

측정 후 도입:

- CloudNativePG 또는 managed PostgreSQL — CloudNativePG 한 인스턴스안을 [ADR 0085](../adr/0085-postgres-on-cloudnativepg.md)가 제안했다(Proposed)
- OpenObserve 단일 저장소(OTel 계측 자체는 보류가 아니라 §8.2의 기본값이다)
- 복잡한 mart가 충분히 늘어난 뒤 dbt
- 읽기 병목 뒤 read replica
- PostgreSQL로 감당하기 어려운 반복 scan/외부 소비자가 증명된 뒤 Parquet export

현재 도입하지 않음:

- Kafka, Redis/Celery, Airflow/Dagster
- Elasticsearch/OpenSearch, ClickHouse
- Spark, Iceberg/Delta, canonical Parquet lake
- 마이크로서비스, service mesh, Argo Events

## 11. 현재 실행 가능 경계

`eatbid` CLI의 command 표(`eatbid/cli/main.py`의 `COMMAND_METHODS`)에 있는 모든 command가 production
composition root에 연결되어 있고, product WorkflowTemplate `eatbid-dataplane`은 그 표의 command만 호출한다.
`infra/tests`가 WorkflowTemplate이 부르는 command와 이 표를 대조하므로 한쪽에만 있는 command는 gate에서
드러난다. 수집 schedule은 CronWorkflow 네 개뿐이며 `poll-open`·`poll-results`·`daily-reconcile`은 활성이고
`reference-refresh`는 `spec.suspend: true`다. 수집이 아닌 예약(백필·재처리 전진, 과거 기록 mart, 회수, 백업, 감시)도
같은 CronWorkflow이며 별도 스케줄러를 두지 않는다. 레거시 Kubernetes CronJob과 수기 `schema.sql`은 base
manifest에서 제거했고, 같은 `infra/tests`가 base·product 렌더 양쪽에서 native CronJob 0을 강제한다
(AGENTS 9·10).

자동 검증은 `apps/dataplane/tests/integration`이 disposable PostgreSQL에 Drizzle migration을 적용한 뒤
`pipeline_services` fixture로 production repository·projector·replay를 그대로 호출하는 방식이다. 초기의
오프라인 전용 `run_foundation_slice` harness와 checkpoint repository는 live pipeline이 같은 네 단계를
소유하게 된 뒤 제거했다. 실패한 실행의 단계별 복구 절차는
[collection-runbook.md](../operations/collection-runbook.md)가 소유한다.
