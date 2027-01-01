---
id: COLLECTION-RUNBOOK
status: active
canonical_for: collection-workflow-recovery-procedures
last_reviewed: 2026-12-24
review_trigger: workflow-template-stage-or-publication-lineage-change
---

# 수집 workflow 운영 runbook

`eatbid-dataplane` WorkflowTemplate의 단계 하나만 다시 돌려 실패한 실행을 복구하는 절차다. 권위는
[`docs/architecture/runtime-and-deployment.md`](../architecture/runtime-and-deployment.md) §2·§3과
[ADR 0015](../adr/0015-canonical-projection-lineage.md)다. 여기 있는 명령은 `kubectl get`·`psql` 읽기와
Workflow 생성뿐이며, 클러스터 manifest 변경(`kubectl apply/patch`)은 Argo CD가 `main`에서 한다.

## 1. 실패한 publication을 재캡처 없이 다시 발행하기 (2026-09-07, EAT-94)

`discover`·`capture`·`normalize`·`validate`가 끝난 뒤 `project` pod만 죽은 경우다. raw·정규화 행과
봉인된 publication manifest는 전부 남아 있고 publication은 `validated`에 머문다 — project transaction이
통째로 되돌아가고 실패 표시(`PROJECTION_CONTRACT`)는 결정적 계약 위반에만 남기 때문이다. 소스는 다시
부르지 않는다.

기본 경로는 §1.2 `replay-pipeline`이다. projector는 잠근 run의 `build_sha`와 다른 build를
`projector version differs from locked run`으로 거부하고 publication을 `failed`로 표시하므로(ADR 0015의
lineage 검사, 완화는 별도 결정), 수정된 새 이미지로 복구하는 한 실패한 publication 자체를 다시 project할
수 없다. 같은 raw를 새 build의 run으로 재정규화·검증·발행하는 것이 replay다. `entrypoint: project`(§1.3)는
run을 만든 이미지와 **같은 `BUILD_SHA`**일 때만 쓰는 부차 경로다.

**대부분은 손대기 전에 예약이 먼저 한 번 시도한다(2026-09-29, EAT-296).** `validated`인 채 6시간이 넘고 창이
미완결인 publication은 감시 기대 `stale-validated-publication`이 publication마다 알린다(normal). 같은
publication은 `replay-advance`(§4.9)의 후보이기도 해서 네 시간 안에 이미지와 무관하게 replay가 한 번 돈다.
알림을 받으면 먼저 그 replay가 돌았는지 본다. 멈춘 뒤 replay가 있었는데도 창이 미완결이면 예약은 더
시도하지 않으므로 그때부터 이 절차로 원인을 본다. 교착(`DeadlockDetected`)·직렬화 충돌·잠금 대기 초과로
죽은 pod는 이제 exit 64(설정)가 아니라 69(일시 장애, `TRANSIENT_NETWORK`)로 끝난다.

### 1.1 전제 확인 (읽기 전용)

```sql
select p.status as publication_status, r.status as run_status, r.build_sha, r.parser_version,
       p.expected_count, p.normalized_count, p.published_count
from ingest.publication p
join ingest.run r using (run_id)
where p.publication_id = :'publication_id'::uuid;
```

- 두 status가 모두 `validated`이고 `expected_count = normalized_count`, `published_count = 0`이어야 한다.
  OOM으로 죽은 publication은 이 상태다. `failed`(PROJECTION_CONTRACT)면 원인이 데이터 계약이므로 이
  절차 전에 원인을 먼저 본다.
- source release는 `sealed`여야 한다(`validate`가 Succeeded했다면 이미 그렇다).
- `r.build_sha`를 다시 돌릴 이미지의 `BUILD_SHA`와 비교한다. 다르면 §1.2, 같으면 §1.3도 가능하다.

### 1.2 기본 경로 — `replay-pipeline`으로 새 run을 만들어 발행

대상 관측은 source release의 상세 관측 전체다. release에는 `discover`의 목록 페이지(`bid-list`)도
관측으로 들어 있으므로 endpoint로 거른다. 실패한 publication `fcc570bc…`의 release
`d3ae064e-4dff-53ce-af12-99ebec9ee3c4` 기준:

```sql
select json_agg(o.observation_id order by o.observation_id)
from ingest.source_release_observation so
join ingest.raw_observation o using (observation_id)
where so.source_release_id = 'd3ae064e-4dff-53ce-af12-99ebec9ee3c4' and o.endpoint = 'bid-detail';
```

결과 배열을 `observation-ids-json`에 넣되 **공백 없이 직렬화한다**(psql의 `json_agg`는 `, `로 잇는다 —
PowerShell이면 `ConvertTo-Json -Compress`). **크기 상한은 파라미터 값 하나가 128 KiB(131,072바이트) 미만**이다.
그보다 크면 Argo 컨트롤러가 파드 템플릿을 ConfigMap으로 내리려 하는데 컨트롤러 Role에 configmaps
`create`가 없어 Workflow가 파드를 띄우기도 전에 `Error`로 끝난다(2026-09-16 실측: 16,469건이 공백 포함
131,752바이트라 680바이트 넘겨 실패, run·publication 행은 남지 않음). 같은 값이 컨테이너 env 하나로도
들어가므로 Linux의 인자 문자열 상한(`MAX_ARG_STRLEN`, 128 KiB)과도 같은 선이다. etcd의 1.5 MiB 상한은
그보다 훨씬 뒤에 있어 실제로는 닿지 않는다.
한 release가 그보다 크면 관측 id 구간을 나눠 replay Workflow 여러 개로 내되(각 구간에 새 publication-id),
각 replay는 자기 run·publication을 따로 갖고 같은 canonical revision을 재사용하므로 발행 사실은 중복되지
않는다(ADR 0015). replay 단계는 2026-10-16부터 발행 mutex 없이 동시에 돌고 공유 행은 참조 잠금이라 동시에 내도 된다(ADR 0070).

```yaml
apiVersion: argoproj.io/v1alpha1
kind: Workflow
metadata:
  generateName: eatbid-replay-d3ae064e-
  namespace: eatbid
spec:
  workflowTemplateRef:
    name: eatbid-dataplane
  entrypoint: replay-pipeline
  arguments:
    parameters:
      - name: source-release-id
        value: d3ae064e-4dff-53ce-af12-99ebec9ee3c4
      # replay run·publication의 새 정체성이다. 실패한 publication id를 다시 쓰지 않는다.
      - name: publication-id
        value: <새 UUID v4>
      - name: observation-ids-json
        value: '[…위 SQL의 JSON 배열…]'
      # 네 시각은 오름차순이어야 하며 UTC로 적는다.
      - name: started-at
        value: "2026-09-07T03:00:00Z"
      - name: normalized-at
        value: "2026-09-07T03:00:01Z"
      - name: validated-at
        value: "2026-09-07T03:00:02Z"
      - name: activated-at
        value: "2026-09-07T03:00:03Z"
```

```powershell
kubectl create -n eatbid -f replay.yaml
kubectl get workflow -n eatbid --sort-by=.metadata.creationTimestamp
```

`replay-pipeline` DAG는 `replay`에서 끝난다. 다시 앉힌 core는 다음 `history-marts` 예약(§4.11)이 과거 기록 mart에
반영한다. 바로 반영해야 하면 §4.11의 손으로 부르는 방법을 쓴다(2026-09-29, ADR 0060).
`replay` pod는 관측을 하나씩 R2에서 읽어 순차로 재정규화한다. 발행 mutex는 잡지 않아 정시 수집을 막지 않는다(ADR 0070).
정규화 결과는 결정적이라 기존 `normalized_record`를 재사용하고, `project`는 batch 스트리밍이라 상주
메모리는 구성원 수에 비례하지 않는다.

Succeeded 뒤 확인(새 publication id로):

```sql
select p.status, p.expected_count, p.published_count, p.projector_version, p.canonical_fingerprint,
       (select count(*) from ingest.publication_record pr
         join core.auction_revision ar using (normalized_record_id)
        where pr.publication_id = p.publication_id) as projected_revisions
from ingest.publication p
where p.publication_id = :'publication_id'::uuid;
```

`status = 'published'`, `published_count = projected_revisions = expected_count`여야 한다.
`core.auction_attempt`는 이 release가 처음 관측한 공고 수만큼 늘어난다(같은 공고를 이미 다른 창이
발행했으면 attempt는 재사용되고 revision만 는다). 원래 publication `fcc570bc…`는 `validated`로 남는다 —
그 run의 build로는 다시 돌리지 않으므로 발행되지 않은 채 진단용으로 보존된다.

### 1.3 부차 경로 — 같은 `BUILD_SHA`일 때 `project`만 다시 돌리기

일시 장애(DB 연결 등)로 죽었고 이미지가 그대로일 때만 쓴다. WorkflowTemplate의 `project` template을
entrypoint로 직접 부른다. template의 `inputs.parameters`는 Workflow `spec.arguments.parameters`에서 같은
이름으로 채워지고, `mode`·`parser-version`·`calc-version`은 template 기본값을 받는다. 발행 mutex는
없다(ADR 0070) — 정시 수집과 함께 돌아도 된다.

```yaml
apiVersion: argoproj.io/v1alpha1
kind: Workflow
metadata:
  generateName: eatbid-reproject-fcc570bc-
  namespace: eatbid
spec:
  workflowTemplateRef:
    name: eatbid-dataplane
  entrypoint: project
  arguments:
    parameters:
      - name: source-release-id
        value: d3ae064e-4dff-53ce-af12-99ebec9ee3c4
      - name: detail-run-id
        value: 4d6cf15d-7949-5051-abe8-9857d3a2b308
      - name: publication-id
        value: fcc570bc-0301-575c-9164-d3980546d64e
```

세 값은 실패한 workflow의 `discover` task output parameter에서 그대로 옮긴다. discovery run이 아니라
**detail run** id다. Succeeded 뒤 §1.2의 확인 SQL을 이 publication id로 돌린다.

이어서 `marts`를 같은 세 값으로 부른다(`entrypoint: marts`, 파라미터 동일). poll-open·daily-reconcile 발행이면
열린 공고 스냅샷을 만들고, 그 밖의 발행이면 과거 기록 mart를 만든다(ADR 0060). 이 진입점의 mutex는 `eatbid-open-snapshot-build`라
예약 `history-marts`(`eatbid-mart-build`)와 서로 기다리지 않는다. 과거 기록 mart를 짓는 동안 예약 회차(07:40·12:40·16:40·20:40)가 겹치면
한쪽 활성화가 거절될 수 있다. 공개된 build는 그대로이므로 실패한 쪽만 다시 돌린다(ADR 0133 결정 3). mart의 `--as-of`는 이
Workflow의 `creationTimestamp`이고 활성 build 전환은 여기서 일어난다(ADR 0034). 두 Workflow를 하나로
묶지 않는 이유는 `workflowTemplateRef`를 쓰는 Workflow가 자기 template을 더할 수 없고 `scheduled-pipeline`
DAG는 `discover`부터 시작하기 때문이다.

## 2. 참가제한지역 라벨을 켜기 — `eat-v3` 기본값 전환과 replay (2026-09-07, EAT-75)

`eat-v3`는 `eat-v2`와 같은 응답을 같은 `auction.v2`로 정규화하되 `ds_areaList.PDLC_NM`을
`location.eligibilityAreas`에 실어 projector가 `core.code_label_observation`을 남기게 한다
([ADR 0038](../adr/0038-additive-ingestion-fields-and-parser-version.md)). 그 라벨이 있어야
`region_mapping`이 행안부 코드와의 `core.code_mapping` 행을 만든다(ADR 0035 결정 6). 순서가 중요하다 —
**템플릿 기본값을 이미지보다 먼저 올리면 옛 이미지가 모르는 version 이름을 받아 `unknown-parser-version`으로
멈춘다**(EAT-95).

### 2.1 순서

1. `eat-v3`를 아는 이미지를 릴리즈하고 Argo CD가 dataplane 이미지를 동기화한 것을 확인한다.
   ```powershell
   kubectl get workflowtemplate eatbid-dataplane -n eatbid -o jsonpath='{.spec.templates[?(@.name=="normalize")].container.image}'
   ```
2. 그 뒤 **별도 커밋**으로 `infra/base/workflows/workflow-template.yaml`의 `parser-version` 기본값을
   `eat-v3`로 올리고 `infra/tests/test_workflow_contract.py`의 기본값 assert를 같이 고친다. 이 커밋은
   EAT-75 branch에 넣지 않았다.
3. 다음 `poll-open`부터 새 관측이 라벨을 싣는다. 확인:
   ```sql
   select count(*) from core.code_label_observation o
   join core.code_value v using (code_value_id)
   join core.code_scheme s using (code_scheme_id)
   where s.namespace = 'eat:eligibility-area';
   ```

### 2.2 이미 발행된 revision의 라벨 — replay 한 번

매핑은 revision이 아니라 코드에 매달리므로 새 수집만으로도 관측된 코드부터 라벨이 쌓인다. 189종을 빨리
채우려면 §1.2의 `replay-pipeline`을 **`parser-version: eat-v3`**로 낸다. `eat-v2`로 replay하면 같은
`(observation, parser_version)` 키에 이미 봉인된 payload가 있어 재사용될 뿐 라벨은 생기지 않고, `eat-v2`
파서 자체는 바이트를 바꾸지 않으므로 비결정 오류도 나지 않는다.

```yaml
  arguments:
    parameters:
      - name: parser-version
        value: eat-v3
      # 나머지는 §1.2와 같다: source-release-id, 새 publication-id, observation-ids-json, 네 시각.
```

replay는 관측마다 새 `normalized_record`·새 `core.auction_revision`을 만들고 원래 eat-v2 발행물은
그대로 둔다(같은 attempt에 revision이 하나 늘어난다). 라벨 수집이 끝나면 `reference-pipeline`의 매핑
단계가 `core.code_mapping`을 채우고, 매핑률은 [`reference-data-coverage.md`](reference-data-coverage.md)
§3에 운영 실측으로 적는다. 그 값이 충분할 때 §4의 mart 전환(새 `calc_version`, `--region-scheme
mois:administrative-region`)을 한다.

## 3. 하지 않는 것

- 실패한 publication의 `status`나 run의 `build_sha`를 SQL로 고치지 않는다. 상태 전이는 CLI transaction만
  하고, `build_sha`를 바꾸면 그 run이 어느 코드로 관측·정규화됐는지의 lineage가 거짓이 된다.
- `project`를 여러 Workflow로 동시에 내지 않는다. mutex가 직렬화하지만 두 번째는 이미 `published`라
  `require_publication_corpus`에서 exit 64로 닫힌다.
- WorkflowTemplate에 `retryStrategy`를 더해 OOM을 재시도로 덮지 않는다. OOM은 `project` 메모리 한도가
  잡아 pod만 죽이며, 원인은 코드나 한도의 문제다(runtime-and-deployment §3).
- `fail-release`를 `onExit` 같은 자동 핸들러에 걸지 않는다. `planned`는 "아직 이어서 할 수 있음"의 정당한
  상태이고 끝나자마자 닫으면 §4.2의 재개가 막힌다. 스스로 닫히는 것은 이어 갈 이유가 없어진 정시 회차뿐이다
  (ADR 0135, §4). 백필의 포기는 사람이 §4.3으로 정한다.

## 4. capture·normalize 단계가 죽은 실행 복구 (2026-09-10, EAT-122)

`validate`에 이르지 못한 실행은 release가 `planned`로 남는다. 원본은 R2·`raw_observation`에 있고
아무것도 발행되지 않았으므로 데이터가 깨진 상태는 아니다. 무엇을 할지는 죽은 pod의 exit code가 정한다.

**정시 회차(`poll-open`, `poll-results`, `daily-reconcile`)는 대개 손대지 않아도 된다.** 같은 모드의 더 늦은 회차가 봉인되면
그 `validate`가 30분 넘게 멎은 앞 회차를 닫는다(ADR 0135). 앞 회차가 받으려던 새 공고와 신호 변경을 새 회차가 다시 고르기
때문이다. 원인이 코드나 설정이면 닫힌 뒤에도 다음 회차가 같은 자리에서 죽으므로 아래 표의 원인 조치는 그대로 한다. 닫힌 회차의
`INTERRUPTED`에는 표의 exit 69와 64로 죽은 `capture`도 섞이므로, 원인은 범주가 아니라 pod의 exit code로 본다. 백필은 스스로 닫히지 않는다.
닫힌 회차는 `validate` 로그의 `superseded-release-closed`나 다음 질의로 본다.

```sql
select sr.release_name, sr.as_of, sr.failure_category
from ingest.source_release sr
where sr.status = 'failed' and sr.as_of > now() - interval '7 days'
order by sr.as_of desc;
```

| 죽은 단계 | exit | 뜻 | 조치 |
|---|---|---|---|
| capture | 69 `TRANSIENT_NETWORK` | 응답 없음, pod 안 재시도 소진 | §4.2 `argo retry` |
| capture | 75 `SOURCE_THROTTLED` | 차단 징후 | 원인 확인 뒤 §4.2, 반복되면 §4.3 |
| discover·capture | 76 `SOURCE_CONTRACT`, 64 `CONFIGURATION` | 계약 위반·설정 오류 | 코드·설정 수정 뒤 새 backfill, 옛 release는 §4.3 |
| capture·normalize | 137 OOM, 143 중단 | 결론 없이 끝남. release는 아직 `planned` | 같은 이미지면 §4.2, 아니면 §4.3 `INTERRUPTED` |
| validate | 65 `DATA_QUARANTINED` | 격리가 있어 발행 불가. release는 **sealed**, publication은 failed | 파서 수정 뒤 §1.2 replay |
| project | 137 OOM, 143 중단 | 결론 없이 끝남. release는 이미 **sealed**라 `fail-release` 대상이 아니다 | §1(replay 또는 같은 이미지의 project 재실행) |

### 4.1 전제 확인 (읽기 전용)

```sql
select sr.release_name, sr.status, r.mode, r.status as run_status, r.failure_category,
       (select count(*) from ingest.request_unit u
         where u.run_id = r.run_id and u.endpoint = 'bid-detail' and u.status = 'captured') as captured,
       (select count(*) from ingest.request_unit u
         where u.run_id = r.run_id and u.endpoint = 'bid-detail') as planned_units
from ingest.source_release sr
join ingest.source_release_run srr using (source_release_id)
join ingest.run r using (run_id)
where sr.status = 'planned'
order by sr.as_of;
```

- `planned` release마다 discovery run(`validated`)과 detail run(`running`)이 하나씩이다.
  `captured < planned_units`면 capture가 덜 끝난 것이다.
- 살아 있는 workflow가 있는지는 `kubectl get workflow -n eatbid --sort-by=.metadata.creationTimestamp`의
  Running 항목과 `release_name`의 시각을 대조한다. 실행 중인 release는 건드리지 않는다.
- 죽은 pod와 exit code는 `kubectl get pods -n eatbid --field-selector=status.phase=Failed`의
  `.status.containerStatuses[0].state.terminated.exitCode`로 읽는다.

### 4.2 같은 이미지에서 실패한 chunk만 다시 돌리기 — `argo retry`

`argo retry`는 Failed·Error 노드와 그 하류만 다시 만들고 Succeeded 노드의 출력은 그대로 쓴다.
`capture`는 같은 run에서 이미 `captured`인 unit을 소스에 다시 묻지 않으므로 다시 도는 chunk도 못 받은
건만 부른다. `argo` CLI가 없으면 controller와 같은 계열의 release를 받는다. `kubectl`만으로는 노드
재실행을 할 수 없다.

```powershell
argo retry -n eatbid <workflow-name>
```

- 실패한 workflow의 dataplane 이미지 digest가 지금 WorkflowTemplate의 것과 **같을 때만** 쓴다. run의
  `build_sha`와 다른 이미지로 이어 가면 `project`가 lineage 검사에서 거부한다(ADR 0015). 다르면 새
  backfill을 낸다.
- 정시 회차는 뒤 회차가 이미 봉인됐으면 이어 가지 않는다. 앞 회차가 닫혀 있어 `capture`가 release를 거부하고,
  받을 변화는 뒤 회차가 받았다(ADR 0135).
- Succeeded 뒤 §4.1 SQL에서 `captured = planned_units`, release `sealed`를 확인한다.

### 4.3 이어 갈 수 없는 release를 닫기 — `fail-release`

이미지가 바뀌었거나 원인이 코드·소스 계약이라 같은 run으로 이어 갈 수 없을 때, 운영자가 release를
`failed`로 닫고 `running` run을 같은 category로 끝낸다. 상태 전이는 CLI transaction만 한다(§3).
category는 죽은 pod의 exit code를 그대로 옮기고, OOM·중단처럼 exit 어휘가 없는 종료는 `INTERRUPTED`다.

```yaml
apiVersion: argoproj.io/v1alpha1
kind: Workflow
metadata:
  generateName: eatbid-fail-release-
  namespace: eatbid
spec:
  workflowTemplateRef:
    name: eatbid-dataplane
  entrypoint: fail-release
  arguments:
    parameters:
      - name: source-release-id
        value: <planned release id>
      # TRANSIENT_NETWORK · SOURCE_THROTTLED · SOURCE_CONTRACT · DATA_QUARANTINED · CONFIGURATION · INTERRUPTED
      - name: failure-category
        value: TRANSIENT_NETWORK
```

```powershell
kubectl create -n eatbid -f fail-release.yaml
```

Succeeded 뒤:

```sql
select sr.status, sr.failure_category, r.mode, r.status as run_status, r.failure_category as run_category
from ingest.source_release sr
join ingest.source_release_run srr using (source_release_id)
join ingest.run r using (run_id)
where sr.source_release_id = :'source_release_id'::uuid;
```

release는 `failed`, detail run은 같은 category의 `failed`, discovery run은 `validated` 그대로여야 한다.
같은 category로 다시 내면 멱등하게 같은 결과를 돌려주고, 다른 category나 이미 `sealed`인 release는
거부된다. 닫은 release의 창은 새 backfill로 다시 낸다.

### 4.3.1 봉인 뒤 멎은 run 닫기 — `close-stalled-run`

`fail-release`는 `planned` release만 닫는다. capture까지 성공해 release가 **봉인된 뒤** 프로세스가
사라지면 그 run은 어느 경로로도 닫히지 않고 `running`으로 남아 `backfill-progress` 위반이 영원히 열려
있다. 2026-09-19에 그런 run이 넷이었다.

**넷의 이유가 서로 달랐다는 것이 이 절차의 전제다.**

| 무엇이 남았나 | 참인 것 | `--outcome` |
| -- | -- | -- |
| 닫는 코드가 없던 시절의 코드목록 run | 투영은 실제로 끝났다 | `published` |
| 운영자가 workflow를 멈춰 생긴 run | 일이 끝나지 않았다 | `failed` + `INTERRUPTED` |
| 사람 승인을 기다리는 참조 파일 run | 아직 살아 있는 결정이다(ADR 0035) | **닫지 않는다** |

한 규칙으로 뭉쳐 닫으면 셋 중 둘에 거짓을 적는다. 무엇이 참인지 **확인한 사람이** `--outcome`으로
말한다. 확인 없이 부르지 않는다.

```yaml
apiVersion: argoproj.io/v1alpha1
kind: Workflow
metadata:
  generateName: eatbid-close-stalled-run-
  namespace: eatbid
spec:
  workflowTemplateRef:
    name: eatbid-dataplane
  entrypoint: close-stalled-run
  arguments:
    parameters:
      - name: run-id
        value: <ingest.run의 run_id>
      # published | failed
      - name: outcome
        value: failed
      # failed일 때만 적는다. published에 적으면 거부된다.
      - name: failure-category
        value: INTERRUPTED
```

닫기 전에 무엇이 참인지 본다. 투영 결과가 실제로 들어갔는지는 그 lane이 만드는 행을 세어 확인한다.

```sql
select r.run_id, r.mode, r.started_at, max(o.fetched_at) as last_observation_at
from ingest.run r left join ingest.raw_observation o using (run_id)
where r.status = 'running'
group by r.run_id, r.mode, r.started_at
order by r.started_at;
```

명령은 **닫는 순간 전진을 한 번 더 본다.** 기대와 같은 90분 기준이며, 그 사이에 되살아난 run은 거부된다.
이미 닫힌 run도 거부된다. 둘 다 사람이 옛 목록을 보고 산 실행을 죽이는 것을 막는 자리다.

### 4.3.2 도는 workflow를 멈출 때 — 멈추는 것도 상태를 바꾸는 일이다

사고 중에 자원을 되찾으려고 도는 workflow를 멈추는 일이 있다. **그 조치 자체가 교착을 만든다.**

2026-09-19에 외부 사용자가 화면을 못 보자 도는 backfill을 `shutdown: Stop`으로 멈췄다. 그 workflow가
`eatbid-source-backfill` 자리 넷을 **붙잡은 채** 끝났고, 다음 회차가 **21시간** 대기만 했다. 아무도
몰랐다 — 대기는 실패가 아니라서 어떤 기대도 울리지 않는다.

덧붙여 그 조치는 **원인도 아니었다.** 3초 시간 초과의 원인은 `shared_buffers` 128MB였다. 즉 효과 없는
조치가 더 큰 정지를 만들었다.

**멈추기 전에.** 그것이 정말 원인인지 먼저 잰다. 급하다고 추측으로 상태를 바꾸면 고치지 못한 채 새
문제만 더한다.

**멈춘 뒤에 반드시.** 자물쇠가 풀렸는지 그 자리에서 확인한다.

```powershell
kubectl -n eatbid get wf <stopped-workflow> -o jsonpath='{.status.synchronization}'
kubectl -n eatbid get wf <waiting-workflow> -o jsonpath='{.status.synchronization}'
```

멈춘 workflow의 노드 id가 다른 workflow의 `waiting.holders`에 남아 있으면 교착이다. 그때는 §4.4로 푼다.
`shutdown: Stop`은 workflow를 끝내지만 controller의 자물쇠 기억까지 지우지는 않는다.

### 4.3.3 예약을 멈출 때 — git으로만 (2026-12-09, ADR 0084 결정 5)

예약(CronWorkflow)을 멈추려면 그 파일의 `spec.suspend`를 `true`로 바꿔 커밋하고 PR로 병합한다. 커밋 메시지에 멈추는
이유를 남기고, 다시 켤 때도 같은 길로 `false`를 커밋한다. 마이그레이션 없는 병합은 자동으로 운영에 나간다(ADR 0081).

kubectl이나 argo CLI로 예약을 멈추지 않는다. 운영 Application이 `selfHeal: true`라 다음 동기화가 git 값으로
되돌리고, 그것이 정상 동작이다(2026-10-07 v0.1.65 동기화가 멈춰 둔 백업을 깨운 사례). 병합을 기다릴 수 없을 만큼 급하면
멈추는 대상은 예약이 아니라 도는 workflow다(§4.3.2).

### 4.4 재부팅·컨트롤러 재시작이 남긴 semaphore 교착 풀기 (2026-09-10, EAT-129)

> **2026-10-16부터 1·2단계는 예약 `eatbid-lock-release`가 10분마다 한다(EAT-361, ADR 0069).** 보유 단계가 끝난 지
> 10분이 지난 Running 회차에 Terminate를 걸고, 그 단계의 결과 보고(WorkflowTaskResult의
> `workflows.argoproj.io/report-outputs-completed`)가 `false`면 `true`로 표시하고, 주인이 놓은 자물쇠를 아직 기다리는
> 회차에 `eatbid.dev/nudge`를 단다. 감시가 `stuck-lock:<회차>`를 critical로 알리고 다음 회차에 해소되면 스스로 풀린
> 것이다. 사람이 할 일은 둘이다. 경보가 해소되지 않거나 경보 문장이 "사람이 풀어야 한다"면(이미 끝난 회차가 자물쇠를
> 남긴 꼴) 아래 마지막 단계로 푼다. `cron-workflow:eatbid-lock-release` 실패가 오면 풀기 회차의 로그(한 줄 JSON의
> `failures`)를 본다.
>
> 원인(2026-10-16 로컬 재현): 재시작 때 단계 파드의 wait 컨테이너가 결과 보고를 끝내지 못하고 죽으면 Argo v4.0.8은
> 그 보고를 미완료로 남긴다. 단계는 Failed인데 끝난 시각이 없고, 회차는 Running인 채 자물쇠를 다시 잡는다.
> `activeDeadlineSeconds`도 이 꼴을 끊지 못한다. DAG 회차는 Terminate로 풀리고 Steps 회차는 보고 표시까지 해야 풀린다.

노드 재부팅이나 controller 재시작이 capture 파드를 죽이면, 죽은 노드가 source semaphore 보유자로 남아
이후 모든 수집이 대기한다. Argo controller는 시작할 때 각 Workflow의 `status.synchronization.holding`에서
보유자를 다시 읽으므로 controller를 다시 재시작해도 같은 보유자가 복원되어 스스로는 풀리지 않는다.

**증상.** `kubectl get wf`는 Running인데 실행 중인 수집 파드가 하나도 없고, 모든 capture 노드가
`Waiting for eatbid/ConfigMap/eatbid-workflow-limits/eatbid-source-limit lock. Lock status: 0/1`이다.

`powershell
kubectl -n eatbid get wf <workflow-name> -o jsonpath='{.status.synchronization}'
`

`holding`의 보유자 노드 id가 이미 Failed인 노드면 교착이다. 같은 id가 `waiting`에도 함께 있으면 확실하다.

**1단계 — 자물쇠를 쥔 workflow를 종료한다.** 그 run은 이미 capture 하나가 영구 실패라 발행에 이르지 못한다.
원본은 R2와 `ingest.raw_observation`에 남고 열린 공고는 다음 회차가 다시 발견하므로 잃는 것이 없다.
JSON 인용이 shell마다 깨지므로 patch는 파일로 넘긴다.

`powershell
'{"spec":{"shutdown":"Terminate"}}' | Set-Content -NoNewline shutdown.json
kubectl -n eatbid patch wf <workflow-name> --type merge --patch (Get-Content shutdown.json -Raw)
`

controller 로그에 `Lock released … availableLocks=1`이 찍히면 풀린 것이다.

**2단계 — 대기하던 workflow를 깨운다.** 자물쇠가 풀려도 대기 중이던 workflow는 스스로 다시 시도하지 않고
controller가 그 workflow를 처리하지도 않는다. annotation을 덮어써 재조정을 유도한다.

`powershell
kubectl -n eatbid annotate wf <waiting-workflow> "eatbid.dev/nudge=$(Get-Date -Format o)" --overwrite
`

Pending이던 노드가 Running으로 바뀌고 파드가 뜨는지 확인한다. 남은 `planned` release는 §4.1로 확인한다. 백필이면 §4.2 또는
§4.3으로 정리하고, 정시 회차는 다음 회차가 닫으므로 그대로 둔다(§4, ADR 0135).

**2단계로 안 풀리면 — 자물쇠 주인을 지우고 controller를 재시작한다 (2026-09-20 실측).**

위 두 단계는 자물쇠를 쥔 workflow가 **살아 있을 때**의 절차다. 이미 `Failed`로 끝난 workflow가 자물쇠를
쥐고 있으면 `shutdown`을 더 걸 것이 없고 annotate로도 안 깨어난다. controller가 시작할 때 각 Workflow의
`status.synchronization.holding`에서 보유자를 복원하므로 재시작만으로도 같은 보유자가 돌아온다.

그래서 **읽을 대상 자체를 없앤 뒤** 재시작한다. 순서가 거꾸로면 효과가 없다.

```powershell
kubectl -n eatbid delete wf <자물쇠를 쥔 끝난 workflow>
kubectl -n eatbid rollout restart deployment/argo-workflows-workflow-controller
kubectl -n eatbid rollout status deployment/argo-workflows-workflow-controller
```

지우기 전에 잃을 것이 없는지 본다. 그 workflow의 관측은 R2와 `ingest.raw_observation`에 남고, 창의 진도는
`ingest.backfill_coverage`가 따로 말한다. 지워지는 것은 Workflow 객체와 그 파드뿐이다.

재시작 뒤 대기하던 workflow의 `status.synchronization`에 `holding`이 생기고 파드가 뜨면 풀린 것이다.
### 4.5 발행이 실패한 창은 전진이 건너뛴다 — `failed-publication-window` (2026-09-16, EAT-235, ADR 0053)

`validate`가 `DATA_QUARANTINED`(65)로 끝나면 release는 sealed, publication은 failed다. 격리가 레코드 범위이고
허용 수 안이면 실패가 아니라 제외로 발행된다(§4.10, ADR 0061). 여기 오는 것은 그 밖의 경우다. 같은 창을 다시 받아도
같은 원본이 같은 자리에서 다시 격리되므로(2026-03 창이 매시 16,469건을 두 번 다시 받았다) 전진 CronWorkflow는
`ingest.backfill_coverage.failed_publications > 0`인 창을 고르지 않는다. 대신 `check-expectations`가
`failed-publication-window` 위반을 창마다 하나씩 열어 두고, 그 위반은 replay가 성공해 창이 완결될 때까지 닫히지
않는다. 대상은 전진이 보는 달 전체 창뿐이며 poll-open의 하루 창은 보지 않는다(EAT-240). 할 일은 재수집이 아니다:

1. 격리 사유를 본다(읽기 전용). `select quarantine_reason, count(*) from ingest.normalization_attempt where run_id = '<detail run>' and status = 'quarantined' group by 1`.
2. 사유가 계약 쪽이면 파서·계약을 고치고 릴리스한다. 원본이 정말 계약 밖이면 그 관측은 격리로 남는 것이 맞고,
   그때는 창을 어떻게 닫을지 별도 결정이다(원장에 적지 않은 부분 발행은 하지 않는다).
3. 새 이미지가 배포된 뒤 §1.2 `replay-pipeline`으로 그 release를 다시 발행한다. revision이 생기면 view의
   `is_complete`가 참이 되어 위반이 해소되고 전진은 다음 창으로 간다
### 4.6 소스가 우리를 막으면 보류가 정시 실행을 멈춘다 — `source-hold` (2026-09-16, EAT-244, ADR 0055)

`capture`가 403·429를 보면 run은 `SOURCE_THROTTLED`(75)로 닫히고 **같은 자리에서 `ingest.source_hold`에 보류가
적힌다**. 길이는 지난 24시간의 보류 수로 15분 → 30분 → 60분 → … → 24시간이다. 보류가 열려 있는 동안:

- 전진 CronWorkflow의 `decide`는 `has-window=false`를 내고 `run`을 건너뛴다. Workflow는 성공으로 끝난다.
- poll-open·daily-reconcile의 `discover`는 소스를 부르기 전에 exit 75로 끝난다. run·release는 만들지 않는다.
  Workflow는 실패로 남고 `cron-workflow:eatbid-poll-open` 위반이 critical로 열린다.
- `source-hold` 기대(critical)가 보류 자체를 위반으로 든다. 풀리면 해소된다. 밤 23~07시에는 보류가 걸릴 때 한 번만 알리고, 보류와 그 때문에 실패한
  poll-open 회차를 아침 7시 뒤 첫 회차에 다시 알린다(ADR 0133 결정 4).

할 일은 재시도가 아니다:

1. 보류를 읽는다(읽기 전용). `select hold_id, detail, held_at, release_after from ingest.source_hold where released_at is null order by held_at desc limit 5`.
2. `detail`의 응답 코드와 `held_by_run_id`로 그 run의 관측(`ingest.raw_observation`)을 보고 소스가 무엇을 돌려줬는지 R2 raw로 확인한다.
3. 소스 정책 위반이 우리 쪽 요청량이면 세마포어·페이지 크기·주기를 고쳐 릴리스한다. 보류는 시각이 지나면 스스로 풀린다 —
   손으로 `released_at`을 쓰지 않는다(수동 운영 쓰기 금지). 급하면 그것이 곧 "사람이 푸는 Workflow 진입점"이 필요하다는 뜻이고 별도 결정이다.
4. 사람이 부르는 `backfill-pipeline`·`replay-pipeline`은 보류를 보지 않는다. replay는 소스를 부르지 않으므로 보류 중에도 안전하다.

### 4.7 계약 빈틈을 한 번에 모으기 — `contract-scan` (2026-09-16, EAT-251)

같은 부류의 격리(음수 사정률, 음수 투찰금액)가 달마다 하나씩 나오면 달마다 ADR·릴리스·replay를 반복한다. 이미
R2에 있는 raw에 지금 파서를 한 번 돌리면 남은 빈틈을 미리 모을 수 있다. 소스 호출 0회, DB 쓰기 0회다.

```powershell
argo submit --from workflowtemplate/eatbid-dataplane -n eatbid --entrypoint contract-scan `
  -p parser-version=eat-v3 -p limit=20000 -p window-start=20250901 -p window-end=20250930
```

- `window-start`·`window-end`를 비우면 발행에 이르지 못한 상세 관측 전부(정규화 안 됨·격리·revision 없음)를
  `limit`까지 본다. 창을 주면 그 창의 release에 속한 관측만 본다.
- 결과는 workflow output parameter `scanned`·`quarantined`·`reasons`(사유별 건수와 예시 공고 id 다섯)와
  stdout이다. `ingest.normalization_attempt`에는 남지 않는다 — 실제 정규화 시도가 아니다.
- 읽는 법: `reasons`의 한 줄이 곧 `quarantine_reason` 한 부류다. 계약 쪽이면 그 부류들을 하나의 ADR·릴리스로
  묶어 고치고, 그 뒤 실패 창들을 §1.2 replay로 닫는다. 소스가 정말 계약 밖이면 격리가 맞고 창을 어떻게 닫을지는
  별도 결정이다.
- 검증: 2025-09 창(EAT-246)에 돌리면 음수 사정률 7건과 `EFT_ALL_AMT` 음수 1건이 그대로 나와야 한다.
.
### 4.9 막힌 창은 예약이 스스로 다시 시도한다 — `replay-advance` (2026-09-18, EAT-274)

발행이 실패한 창을 사람이 창마다 닫던 것을 기계로 옮겼다. 2026-09-17에 세 창(2025-03·04·09, 51,597건)을
손으로 닫으면서 절차가 확립됐고, 백필이 2021-09까지 내려가는 동안 같은 일이 계속 생긴다.

- 네 시간마다 25분에 `eatbid-replay-advance`가 돈다. 다시 시도할 창이 없으면 아무것도 하지 않고 성공한다.
- **실패한 창을 고르는 규칙은 하나다.** 실패한 publication을 만든 `build_sha`가 지금 이미지의 것과 다를 때만 고른다.
  같은 이미지로 다시 돌리면 결과가 같으므로 무한 반복이 생기지 않는다. 바꿔 말해 **파서나 계약을 고쳐
  배포하는 것이 곧 "이 창을 다시 시도한다"는 승인**이다. 손으로 제출할 일이 없다.
- **검증 뒤 멈춘 창도 후보다(2026-09-29, EAT-296).** project pod가 결론 없이 죽으면 publication은 `failed`가
  아니라 `validated`에 남는다(2026-09 daily-reconcile 두 창, `core.organization` 교착). `validated`인 채 6시간이
  넘고 창이 미완결이면 **이미지가 같아도** 고른다 — 멈춤은 결과가 아니라 중단이라 다시 돌리면 풀린다. 대신
  그 publication의 `validated_at` 뒤에 그 release의 관측으로 시작한 replay run이 하나라도 있으면 다시 고르지
  않는다. replay run은 `source_release_run`에 매이지 않으므로 `replay_input` → `source_release_observation`으로
  release를 찾는다. 그 뒤로도 미완결이면 `stale-validated-publication` 위반이 열려 있고 사람이 §1로 본다.
- **해소되지 않은 제외가 남은 창도 후보다(2026-09-29, EAT-294, ADR 0061).** 발행은 성공했으므로 failed도 stalled도
  아닌 `excluded` 상태이고, 규칙은 failed와 같다 — 해소 안 된 제외 관측을 마지막으로 시도한 run(그 제외를 적은 발행의
  run이나 그 관측을 받은 replay run)의 이미지가 지금 이미지와 다를 때만 고른다. §4.10.
- 이미 발행에 성공한 release는 후보에서 빠진다. 한 창이 여러 번 실패한 뒤 성공했다면 그 창은 닫힌 것이고
  실패 기록은 진단용으로 남는다.
- `replay`에 관측 id를 주지 않으면 그 release의 상세 관측 전부가 대상이다. 예약 경로가 그렇게 부른다.
  사람이 부분 재처리를 할 때만 `--observation-id`를 준다(§1.2).

계약을 고쳐 배포했는데도 같은 창이 계속 실패하면 원인이 그 계약이 아니다. §4.7 `contract-scan`으로 사유를
모으고 남은 부류를 본다.

### 4.8 물린 mart build의 행 회수 — `reap-marts` (2026-09-17, EAT-254)

mart는 발행마다 새 build로 통째 다시 만들고 이전 활성 build를 `superseded`로 물린다(ADR 0034). 물린 build의
행은 `retain_until`(회차 요약·낙찰률 분포 3시간, 열린 공고 스냅샷 7일)까지만 필요하다. 2026-09-16 실측은 build
901개 중 활성 3개, 만료 629개, mart 20GB였다.

회차 요약·분포는 처음에 1일 보존·하루 한 번 회수였다. 백필로 한 벌이 열 배쯤 커지자(회차 요약 87만 행) 30분마다
물리는 사본 46벌이 55GB를 들고 노드 디스크를 90%까지 채웠다(2026-10-07, EAT-303). 그 물린 build는 아무도 읽지
않으므로(지난 build를 읽는 것은 참여 수 추이의 스냅샷뿐이다) 3시간으로 줄이고 회수를 매시간으로 바꿨다.

- 매시 45분(KST) `eatbid-mart-reap` CronWorkflow가 `reap-marts`를 부른다. 시한이 지난 superseded build의 mart
  행과 보유율 행을 build마다 한 transaction으로 지우고 원장 `mart.build` 행은 계보로 남긴다. 어떤 수집 DAG에도
  들지 않고 mutex도 잡지 않는다.
- 결과는 workflow output parameter `reaped-builds`·`deleted-rows`와 stdout이다. 같은 날 다시 불러도 이미 행이
  없는 build는 보고에 실리지 않는다.
- 회수가 하루 넘게 밀리면 기대 `mart-reap-lag`이 연다. cron 회차가 죽었거나 suspend됐는지를 본다.
- 손으로 부를 때:

  ```powershell
  argo submit --from workflowtemplate/eatbid-dataplane -n eatbid --entrypoint reap-marts
  ```

- 지운 행의 디스크는 PostgreSQL 안에서 재사용된다(autovacuum). 파일 크기를 줄여 OS에 돌려주는 것은 `VACUUM FULL`
  이고 그동안 그 표를 잠그므로 별도 결정이다 — 이 절차는 그것을 하지 않는다.

### 4.9 품목 라벨에 어휘 밖 낱말이 나타났다 — `item-vocabulary-gap` (2026-09-17, EAT-255)

품목 원자 어휘(`eatbid:auction-item`, 원자 8개)는 2026-09-16 전수 실측에서 라벨 조각 90,906개를 빠짐없이 덮었다.
그래도 빌더는 어휘 밖 조각을 **조용히 버리지 않는다** — 다리표(`open_auction_snapshot_item`)에 행을 만들지 않는
대신 `mart.build_vocabulary_gap`에 조각과 행 수를 build마다 남기고, `check-expectations`가 활성 스냅샷 build에 그
행이 있으면 조각마다 위반 하나를 연다. 위반이 열린 동안 그 행들은 화면에서 `품목 미상`으로 보이고 품목 필터에 안
걸린다. 할 일:

1. 조각을 본다(읽기 전용). `select fragment, row_count from mart.build_vocabulary_gap gap join mart.build b using (build_id) where b.status = 'active' and b.mart_name in ('open_auction_snapshot', 'org_round_summary')`. 스냅샷과 회차 요약이 같은 규칙으로 다리표를 채우므로 둘 다 본다(EAT-256).
2. 원천이 새 원자를 보내기 시작한 것이면 `packages/db/src/seeds/auction-items.ts`와 `packages/contracts/src/values/auction-item.ts`,
   `apps/dataplane/src/eatbid/source/eat/code_schemes.py`의 목록을 함께 늘린다(셋이 같은 여덟을 읽는지 단위 시험이 고정한다).
   묶음 이름(`축산물`)이나 오타처럼 원자가 아닌 것은 어휘에 넣지 않는다. 그런 낱말은 낱말 표(`core/item_words.py`, ADR 0138)에 더하면 다음 build부터
   `…_item_reading` 표에 읽힌다. 표를 고치면 `ITEM_WORDS_VERSION`을 올린다.
3. 시드가 든 이미지가 배포되면 다음 build부터 다리 행이 생기고 격리 행이 사라져 위반이 닫힌다. 재수집·replay는 필요 없다
   (원본 라벨은 `item_label`에 그대로 있다).

낱말 표가 옛 낱말을 읽어 내도 이 위반은 닫히지 않는다. 위반은 eaT 품목 어휘(`scheme_namespace = 'eatbid:auction-item'`)의 빈틈을 세고, 옛 낱말은 여전히
그 어휘 밖이기 때문이다. 낱말 표에도 없는 낱말은 같은 표에 `eatbid:item-words`로 따로 세며 경보를 울리지 않는다. 표를 넓힐 때 본다(읽기 전용).

```sql
select gap.fragment, gap.row_count
  from mart.build_vocabulary_gap gap join mart.build b using (build_id)
 where b.status = 'active' and b.mart_name = 'org_round_summary' and gap.scheme_namespace = 'eatbid:item-words'
 order by gap.row_count desc limit 50;
```

읽은 수와 채운 시간은 다음 SQL로 본다(읽기 전용). 이 표가 처음 든 이미지가 배포된 뒤 첫 `history-marts`(§4.11)에서 한 번 확인한다. 원문 표본에서 품목 칸이 빈 공고의 94%가
제목으로 읽혔으므로 `title`이 가장 많아야 한다.

```sql
select b.mart_name, b.build_id, w.words_version  -- null이면 아직 글을 읽지 않은 build다
  from mart.build b left join mart.build_item_words w using (build_id)
 where b.status = 'active' and b.mart_name in ('open_auction_snapshot', 'org_round_summary');
select r.source, r.certainty, count(*) as items, count(distinct r.auction_attempt_id) as rounds
  from mart.org_round_summary_item_reading r join mart.build b using (build_id)
 where b.status = 'active' and b.mart_name = 'org_round_summary'
 group by 1, 2 order by items desc;
select build_id, fill_finished_at - fill_started_at as fill_duration, row_count
  from mart.build where mart_name = 'org_round_summary' order by build_id desc limit 5;
```

### 4.10 발행에서 뺀 공고가 남아 있다 — `unresolved-exclusion` (2026-09-29, EAT-294, ADR 0061)

`validate`는 관측 하나에 갇힌 격리(깨진 XML, Nexacro 구조, 상세 한 행이 아님, 한 칸의 계약 위반)를 창 전체
실패로 만들지 않고 발행에서 뺀다. 허용 수는 발행마다 `min(50, max(1, floor(1% × 기대 수)))`이고, 뺀 공고는
`ingest.publication_exclusion`에 `normalize` 단계로 한 행씩 적힌다. 이 창은 원장 덕에 `is_complete`라 전진이
다시 받지 않는다. 대신 `check-expectations`가 revision을 못 얻은 제외가 있는 창마다 `unresolved-exclusion`(normal)을
연다. 다음은 제외가 되지 않고 지금처럼 발행 전체를 실패시킨다: 허용 수 초과, 목록에 없는 격리 사유, 요청·기대
수 불일치, 코드 체계 누락, `source_entity` 중복, `parser_version` 불일치, 모르는 `record_type`, 해석된 레코드의
미검토 schema, chronology·fingerprint 불일치.

1. 무엇을 뺐는지 본다(읽기 전용). `select e.reason_code, count(*), min(e.reason) from ingest.publication_exclusion e join ingest.publication p using (publication_id) where p.status = 'published' group by 1`.
   창 하나면 `ingest.backfill_coverage`의 `excluded_ids`·`unresolved_exclusions`를 함께 본다.
2. 사유가 계약 쪽이면 §4.7처럼 부류를 모아 파서·계약을 고치고 릴리스한다. 새 이미지가 배포되면 `replay-advance`가
   그 창을 `excluded` 상태로 스스로 고른다 — 해소 안 된 제외를 마지막으로 시도한 이미지와 지금 이미지가 다를 때만이다.
   같은 이미지로는 다시 고르지 않으므로 반복되지 않는다.
3. 제외된 관측이 revision을 얻으면 해소되고 위반이 닫힌다. 원본이 정말 계약 밖이면 제외로 남는 것이 맞고, 위반을
   계속 열어 둘지 닫을지는 별도 결정이다. 원장 행을 손으로 지우거나 `excluded_count`를 고치지 않는다 — 등식이
   깨져 다음 재검증이 발행을 거부한다.

**화면에서 어떻게 보이나(EAT-295).** 서버는 원장(ingest)을 읽지 않으므로 mart 빌더가 build마다 원장 전체에서 두
부속 표를 파생한다(`mart-r11`부터). 이미 공개된 공고의 더 늦은 관측이 빠졌으면 `mart.build_stale_auction`에 한
행이 생기고, 공고 상세 API의 `latestObservation`이 `not-reflected`가 되어 상세 화면 제목 아래에 "최신 관측 반영
안 됨 · eaT에서 (빠진 관측 시각)에 받은 내용은 형식 문제로 반영하지 못했어요. 아래는 (지금 보이는 관측 시각)에 받은
내용이라 지금 eaT와 다를 수 있어요."라는 문장이 뜬다. 달별 수는 `mart.build_exclusion_month`에 실려 분석 응답
`meta.periodCoverage[].exclusions`로 나가고, 상세의 표본 수 아래에 "이 기간 전국 수집에서 원천 형식 문제로 발행에서
뺀 공고가 N건 있어요(YYYY-MM n건, …)."가 보인다. 미반영 표시는 활성 열린 공고 스냅샷 build, 달별 수는 활성 `org_round_summary` build 기준이다(ADR 0060 결정 3).
replay로 해소돼도 미반영 표시는 다음 poll-open 스냅샷 build까지, 달별 수는 다음 `history-marts` 회차(§4.11)까지 남는다. 표시가 원장과 다르면 먼저 활성 build의 `calc_version`이
`mart-r11` 이상인지 본다 — 옛 build에는 부속 행이 없어 제외를 0건·반영됨으로 읽는다.

### 4.11 과거 기록 mart는 하루 네 번 — `history-marts` (2026-09-29, EAT-300, ADR 0060)

발행 DAG의 `marts`는 열린 공고 스냅샷만 만든다. 회차 요약(`org_round_summary`+품목 다리표)과 낙찰률 분포
(`win_rate_distribution_monthly`)는 `eatbid-history-marts` CronWorkflow가 매일 07:40·12:40·16:40·20:40 KST에
`build-history-marts`로 만든다. 입력은 가장 늦게 발행된 publication이고, 그것을 같은 `calc_version`으로 이미 반영한
활성 build가 있는 mart는 건너뛴다. 새 발행이 없으면 결과 `marts`가 빈 배열이고 성공이다 — 실패가 아니다.

- 분석·기관 이력이 오늘 개찰을 안 보여 준다: 다음 회차 시각 전인지 먼저 본다. 지났으면 마지막 회차가 Succeeded인지,
  그 결과의 `marts`가 비었는지 본다. 비었는데 새 발행이 있었다면 그 발행의 `activated_at`이 활성 build의 발행보다
  이른지 본다(재처리 발행은 decide 시각을 쓰므로 늦게 커밋돼도 "최신"이 아닐 수 있다 — 다음 발행 뒤 회차가 반영한다).
- mart별 계산 시간은 원장에서 읽는다(읽기 전용).

  ```sql
  select mart_name, build_id, status, fill_finished_at - fill_started_at as fill_duration
    from mart.build
   where fill_started_at is not null
   order by build_id desc
   limit 20;
  ```

  `fill_finished_at`이 null인 `building`/`failed` build는 채우다 끊긴 것이다. 이 열이 생기기 전(2026-09-29 이전)의
  build는 둘 다 null이다.
- 손으로 부를 때(예약을 기다리지 않고 지금 반영):

  ```powershell
  argo submit --from workflowtemplate/eatbid-dataplane -n eatbid --entrypoint history-marts
  ```

  mutex `eatbid-mart-build`를 업체 mart·학습·값 계산과 함께 쓰므로 겹치면 값 계산(07~22시 매시 :54)이 기다린다. 정시 수집의 스냅샷 단계는
  다른 mutex라 기다리지 않는다(ADR 0133). 업무 시간에는 되도록 예약에 맡긴다.
- 배포 주의: 이 변경의 마이그레이션(`mart.build` 열 추가)은 mart build가 도는 동안 `lock_timeout` 5초에 걸려 실패한다.
  20:40 회차가 끝난 뒤(대략 21:30 이후, workflow 목록으로 확인)나 예약 회차 사이의 주말에 배포한다.

### 4.12 학습 맞춤 값이 지난 회차를 반영하지 못했다 — `learned-pick-value-lag` (2026-12-06, #256, ADR 0076)

`eatbid-learned-pick-values`가 매일 17:10·21:10 KST에 값 받는 업체(값 계산 대상 view `app.learned_pick_value_target`에 있고 지금
자리가 있는 계정의 업체)와 그 자리의 지역에 열린 마감 전 하한 90% 공고의 값 build를 만든다(ADR 0118, ADR 0156 결정 14). 이 기대는 가장 최근에 지난 회차(여유 2시간 뒤) 시각에 활성 모형과
회차 전부터 대상이던 업체(view의 `target_since`와 자리에 넣은 시각이 모두 회차보다 이름)가 있었는데, 활성 값 build가 그 회차 전 최신 발행이나 모형
활성화를 반영하지 못했거나 그 업체를 build의 업체 기록(`mart.learned_pick_value_firm`)에 받지 않았을 때 열린다. 옛 업체별
스위치(`app.learned_pick_enablement`)는 보지 않는다(#628). 입력이 그대로면 값 build는 새로 생기지 않으므로 "build가
하루 넘게 안 바뀜"은 장애가 아니다. 서버는 값이 없거나 공고 내용이 바뀐 곳에서 지금 계산식 값으로 물러선다.

**값 build가 고르는 입력과 이 기대가 기다리는 입력(2026-12-09, #388).** 값 build는 회차 시각에 보이는 발행 가운데
`activated_at`이 가장 늦은 것을 입력으로 적는다(`mart/history_schedule.py`, 과거 기록 mart와 같은 규칙). poll-open만이
아니라 replay·daily-reconcile 발행도 고른다. 그런데 **replay 발행의 `activated_at`은 실행을 시작한 시각이다** — 2026-12-08
15:25 replay는 실제로 15:26~16:43에 돌았는데 발행 시각이 15:25:07로 적혔다(#391). 그래서 회차 직전 시각이 찍힌 replay
발행은 회차 때 아직 커밋 전이라 값 build가 볼 수 없었고, 기대가 나중에 그것을 "회차 전에 있었다"고 읽어 2026-12-09에
거짓 경보가 났다(missed_slot 12-08 21:10 KST, replay 3ef2a639가 20:25로 찍힘, 실제 활성 build 4793은 그때 보이던
poll-open 53a94206을 바르게 골랐다). 기대는 이제 **replay 발행을 회차 시각보다 replay 실행 상한(8시간,
`replay-advance.yaml`의 activeDeadlineSeconds) 넘게 앞선 것만** 기다린다. 그보다 앞서 시작한 replay는 회차 전에 커밋됐거나
실패했다. replay를 통째로 빼지 않는 이유는 파서를 고친 replay가 열린 공고 내용을 바꿀 수 있어서다 — 그런 replay를 다음 회차까지
놓치면 여전히 울린다. 지금 replay-advance는 원문 오기로 못 푸는 제외 창을 같은 지문으로 다시 발행할 뿐이라(#389) 내용이
바뀌지 않는다.

경보가 울리면 detail의 `expected_publication_id`가 어느 수집 방식인지 먼저 본다(읽기 전용):

```sql
select p.publication_id, p.activated_at, r.mode, r.workflow_name, r.started_at, r.ended_at
  from ingest.publication p join ingest.run r using (run_id)
 where p.publication_id = '<expected_publication_id>';
```

`mode = replay`이고 `activated_at`이 missed_slot 8시간 안이면 이 기대의 결함이다(위 규칙이 빠졌거나 replay 상한이 바뀌었다).
그 밖이면 아래 순서로 값 회차를 본다.

- 먼저 그 회차가 돌았는지 본다. `argo list -n eatbid --prefix eatbid-learned-pick-values` — 실패면 로그의 마지막 JSON 한 줄
  (`status`·`reason`)과 오류를 본다. Pending으로 오래 섰으면 mutex `eatbid-mart-build`를 누가 쥐었는지 본다(§4.4).
- 활성 값 build와 입력 발행(읽기 전용):

  ```sql
  select b.build_id, b.status, b.activated_at, b.publication_id, p.activated_at as input_published_at, b.row_count
    from mart.build b left join ingest.publication p using (publication_id)
   where b.mart_name = 'learned_pick_value'
   order by b.build_id desc limit 5;
  ```

- 손으로 한 번 다시 돌린다(예약을 기다리지 않음). 같은 mutex를 잡는 과거 기록 mart가 돌고 있으면 그 뒤에 시작한다.

  ```powershell
  argo submit --from workflowtemplate/eatbid-dataplane -n eatbid --entrypoint learned-pick-values
  ```

- 다시 돌려도 이미 있는 값은 다시 계산하지 않는다(ADR 0148 결정 2). 활성 build가 같은 규칙의 것이면 공고의 관측 입력이 바뀐 줄만 계산하고 나머지는 옮겨 적는다. 모형이 바뀌어도 같다.
  지난 회차의 원본, 파서, 모형을 고쳐 열린 공고의 값을 모두 다시 만들어야 하면 `learned_pick/tickets.py`의 `TICKET_RULE_VERSION`을 올려 배포한다. 그때 이번 모형의 기억이 최소 건수보다 적은 업체는 앞서 만든 목록을 잃고 전국 규칙을 받는다. 고른 배수의 규칙까지 바꿨으면
  `values_job.py`의 `VALUE_RULE_VERSION`을 올린다. 줄을 어느 build가 계산했는지는 `mart.learned_pick_value.computed_in_build_id`에 있다.

- 2026-12에는 운영 학습이 없다(ADR 0076 2026-12 한시 보완). 그달 모형은 이미지에 실린 연구 동결본을 운영자가 한 번 올린다.
  활성 모형이 없으면 값 회차는 `no-active-model`로 건너뛰고 이 기대도 울리지 않는다. 운영 DB 쓰기라 사람이 정한 뒤에만 부른다.

  ```powershell
  argo submit --from workflowtemplate/eatbid-dataplane -n eatbid --entrypoint learned-pick-model-import -p frozen-month=2026-12
  ```

  2027-01부터는 `learned-pick-train`(#284)이 매달 3일 새벽에 모형을 만들고, "그달 모형 없음" 기대(§4.13)가 함께 들어온다.

### 4.13 그달 학습 맞춤 모형이 없다 — `learned-pick-model-missing` (2026-12-10, #284, ADR 0076)

`eatbid-learned-pick-train`이 매달 3일 03:10 KST에 개찰 달 M 모형을 배운다. 2025-06부터 M−2달까지의 (업체, 달) 학습 단위로
배우고 M−1달로 걸음과 λ를 고른 뒤 `mart.learned_pick_model` build로 물리고, 같은 workflow가 값 계산을 이어서 돈다. 인자는 연구
동결본(`FREEZE.json`) 그대로이고 CPU 4스레드다. 이 기대는 4일 09:00 KST가 지났는데 활성 모형 build의 개찰 달이 이번 달이 아닐 때
열린다(2027-01부터). 그달 모형이 없는 동안 올라온 공고는 앞 달 모형으로 계산하므로 화면은 비지 않는다. 그 공고들은 모형이 생긴 뒤에도 앞 달 모형의 값을 마감까지 쓴다(ADR 0148 결정 2).

- 먼저 그 회차가 돌았는지 본다. `argo list -n eatbid --prefix eatbid-learned-pick-train`. 실패면 학습 단계 로그의 마지막 JSON
  한 줄(`status`·`reason`·`validation_ratio`·`chosen_step`·`peak_memory_mib`)과 오류를 본다. `[learned-pick-train]`으로 시작하는
  줄이 읽기·창고·300걸음마다의 검증 비율을 찍는다. OOMKilled면 `peak_memory_mib`가 없으니 학습 단계 파드의 `resources.limits`를
  올리는 PR을 먼저 낸다(창고는 달마다 약 0.25GB 는다).
- Pending으로 오래 섰으면 mutex `eatbid-mart-build`를 누가 쥐었는지 본다(§4.4).
- 활성 모형(읽기 전용):

  ```sql
  select b.build_id, b.status, b.activated_at, m.award_month_kst, m.trained_by, m.validation_b0_ratio,
         m.lambda_value, m.chosen_step, m.train_unit_count, m.past_round_count
    from mart.learned_pick_model m join mart.build b using (build_id)
   order by b.build_id desc limit 5;
  ```

- 손으로 한 번 다시 돌린다. 그달 운영 모형이 이미 활성이면 학습은 `already-trained`로 아무것도 하지 않는다. 연구 동결 모형이
  활성이면 운영 모형으로 바꾼다. 운영 DB에 쓰므로 사람이 정한 뒤에만 부른다.

  ```powershell
  argo submit --from workflowtemplate/eatbid-dataplane -n eatbid --entrypoint learned-pick-train -p award-month=2027-01
  ```

- 검증 비율이 1.0이고 λ가 0이면 B0를 넘는 걸음이 없었다는 뜻이다. 그 모형의 값은 B0와 같다(결정 4). 장애가 아니라 상위 issue
  #252에 달마다 남길 복기 재료다.

### 4.14 새 공고가 늦게 보인다 — `auction-e2e-slo` (2026-12-11, #634, ADR 0115)

ADR 0115 결정 1의 SLO는 "공고가 투찰 가능해진 뒤 우리 화면에 그 공고와 값이 함께 보임, p95 10분"이다. 이 기대는 지난 1시간
`monitoring.auction_latency`의 표본으로 "보임"과 "값"의 p95를 따로 재고, 둘 중 하나가 10분을 넘으면 열린다. 지금은 보고만 한다
(normal). 통지를 켜는 것은 #645다. 감시 줄(#636)과 사건 이음(#640)이 들어오기 전에는 값이 17:10·21:10 회차(또는 한시 매시 :54)에서만
붙으므로 값 p95가 늘 넘는다 — 그 숫자가 지금 구조의 기준선이다.

- 시작점의 근거부터 본다. `start_basis`가 `posted`(원천 등록 시각 `FRST_REG_DT`)인지 `prior-run`(직전 회차가 창 안에 두고도
  못 봄)인지에 따라 숫자의 뜻이 다르다. `pre-existing`·`outside-window`·`unknown`은 표본에서 빠진다.

  ```sql
  select start_basis, count(*),
         percentile_cont(0.95) within group (order by coalesce(first_visible_at, now()) - start_at) as visible_p95,
         percentile_cont(0.95) within group (order by first_valued_at - start_at) as valued_p95
    from monitoring.auction_latency
   where first_listed_at >= now() - interval '1 day'
   group by start_basis;
  ```

- 늦은 공고 하나를 골라 단계별 시각을 본다. 감지(`first_listed_at`) → raw(`first_raw_at`) → 발행(`first_published_at`) →
  보임(`first_visible_at`) → 값(`first_valued_at`) 가운데 어디서 벌어졌는지가 원인이다. 감지가 늦으면 수집 회차가 돌지 않은 것이고
  (§4.4, `cron-workflow`), 발행 뒤 보임이 늦으면 `marts` 단계(`eatbid-open-snapshot-build` mutex)를 본다.
- 처음 본 시각은 실시간 모드(`poll-open`·`poll-results`·`daily-reconcile`)의 discover만 적는다. 백필은 적지 않는다.

### 4.15 지난 공고의 예비가격 후보 옮기기 — `backfill-reserve-price-draws` (2026-12-24, #1293, ADR 0134)

`core.reserve_price_draw`는 새로 투영하는 공고부터 채워진다. 그 전에 공개한 공고는 이 명령이 공고마다 가장 새 개정본 하나씩 옮긴다. **옮기기는
운영 DB 쓰기라 사장님 승인을 받은 뒤 사람이 제출한다.** 예약하지 않는다. 옮기지 않아도 화면은 열리고, 지난 공고의 다시 보기에서 번호 단계만
빠진다.

| 인자 | 값 | 비우면 |
| --- | --- | --- |
| `draw-mode` | `count`(옮길 양만 셈, 쓰지 않음), `copy`(옮김) | `count` |
| `opened-from` | 개찰 예정일의 시작(한국 시간, `YYYY-MM-DD`). 그날부터 열린 공고만 다룬다. 모든 공고는 `all` | 명령이 거절하고 끝난다 |

1. 릴리스를 확인한다. 표를 만든 마이그레이션과 투영이 함께 나가 있어야 한다. 새 공고의 줄이 생기고 있으면 된다. 배포 전에 시작한
   재처리(`replay`)가 남아 있으면 끝난 뒤에 제출한다. 옛 이미지는 줄을 만들지 않으므로 옮기기가 지나간 범위에 줄 없는 공고를 늦게 남길 수 있다.

   ```sql
   select count(*) as draws, max(auction_revision_id) as last_revision_id from core.reserve_price_draw;
   ```

2. 옮길 양을 센다. 아무것도 쓰지 않는다. 날짜는 화면이 여는 최근 1년(366일)의 첫날로 바꾼다.

   ```powershell
   argo submit --from workflowtemplate/eatbid-dataplane -n eatbid --entrypoint backfill-reserve-price-draws -p draw-mode=count -p opened-from=2025-12-24
   ```

   결과의 `draws`가 옮길 줄 수이고 `estimated-bytes`가 표와 색인의 예상 크기다. 한 줄은 860바이트로 어림한다(합성 7만 5천 줄 실측). WAL도 비슷한
   크기로 쌓인다. 노드 여유가 `estimated-bytes`의 세 배에 5GB를 더한 것보다 적으면 시작하지 않는다.
   최근 1년은 로컬 합성 자료로 세기 20초, 옮기기 1분쯤이다. 운영은 디스크에서 읽어 더 걸린다. 여기서 걸린 시간의 네 배를 옮기는 시간으로 본다.
   **승인을 여쭙기 전에 `opened-from`, `draws`, `estimated-bytes`, 걸린 시간을 적어 둔다.** 성공한 Workflow는 1시간 뒤 지워진다.
   `auctions-without-candidates`는 정규화 기록에 후보가 없는 공고다. 유찰과 개찰 전 공고가 여기에 들어가므로 0이 아닌 것이 정상이다.
3. 승인을 받고 최근 1년을 옮긴다. 날짜는 2번과 같게 적는다.

   ```powershell
   argo submit --from workflowtemplate/eatbid-dataplane -n eatbid --entrypoint backfill-reserve-price-draws -p draw-mode=copy -p opened-from=2025-12-24
   ```

   공고 id 5,000개마다 커밋하고 로그에 `mode=copy opened-from=… auction=<지금>/<끝> draws=…` 한 줄을 남긴다. 발행 mutex를 잡지 않으므로 정시 수집은
   그대로 돈다. 공고 id는 개찰일 순서가 아니고 빈 번호도 많아 `draws`가 고르게 늘지 않는다. 진행은 `auction`으로 본다.
4. 끊기면 같은 명령을 다시 제출한다. 이미 있는 줄은 건너뛰고 빠진 줄만 채운다. 풀어야 할 자물쇠는 없다. exit 69는 같은 개정본을 다시
   투영하는 재처리와 부딪혔다는 뜻이다. 고칠 것 없이 다시 제출하면 된다.
5. 끝나면 2번을 다시 제출해 `draws`가 0인지 확인한다. 0이 아니면 3번을 한 번 더 제출한다.
6. 옛 공고까지 옮기기로 하면 `opened-from=all`로 2~5번을 되풀이한다. 이미 옮긴 최근 1년은 건너뛴다.

- 뽑힘 표시(`CHC_YN`)가 Y·N이 아닌 후보도 투영과 똑같이 새 코드값으로 옮긴다. 응답에서는 뽑힘 여부가 null로 나간다. 아래 조회에 Y·N 말고 다른 코드가
  있으면 뜻부터 확인한다.

  ```sql
  select value.code, value.code_value_id from core.code_value value join core.code_scheme scheme using (code_scheme_id)
   where scheme.namespace = 'eat:reserve-price-selection-flag';
  ```

- `reserve_price_draw_candidates_present` 위반으로 멈추면 번호·배율·금액 가운데 빈 칸이 있는 정규화 기록이 있다는 뜻이다. 그 묶음만 취소되고
  앞 묶음은 남는다. 값을 채워 넣지 말고 그 기록부터 확인한다.
- 잘못 옮겼으면 `core.reserve_price_draw`에서 그 개정본의 줄을 지우고 다시 제출한다. 원본은 정규화 기록에 그대로 있다.

### 4.16 실제 개찰 시각을 켜고 지난 공고를 한 번에 다시 읽기 — `eat-v8` (2026-12-24, #1311, #496, #635)

`eat-v8`은 `eat-v7`이 읽는 것에 실제 개찰 시각(`RL_OPNG_HR`)과 품목 글자(품목 내역, 공동구매 학교 줄)를 더 읽는다. 새 공고는 아래 1번만으로 채워지고,
지난 공고는 원문을 다시 읽어야 채워진다. 다시 읽을 때마다 정규화 기록·개정본·명단 행이 공고마다 한 벌씩 늘어나므로 **세 가지 빈칸을 `eat-v8` 한 번으로
채운다.** `eat-v6`이나 `eat-v7`로 먼저 내지 않는다.

| 빈칸 | 구간 | 채우면 쓸 수 있는 것 |
| --- | --- | --- |
| 실제 개찰 시각 `actual_opened_at` | 기본값을 바꾸기 전의 모든 공고 | 개찰 다시 보기(#1292)에서 실제로 연 순간. 없으면 예정 시각만 보인다 |
| #496 core `item` 코드 행 | 마감 2025-10~2026-08, 143,151 공고 | K2 학습의 품목 특징. 화면 분석은 라벨에서 읽어 이미 채워져 있다 |
| #635 게시 시각 `posted_at` | `eat-v7` 기본값 전의 6개월 | 게시부터 보일 때까지의 지연 |

**배포할 때 — `eat-v8`을 켜지 않아도 발행이 잠시 멈춘다.** 새 이미지의 투영은 parser 버전과 상관없이 `actual_opened_at` 열에 쓴다. 이미지는 동기화의
첫 단계에 바뀌고 마이그레이션 Job은 그다음에 돈다. 그 사이에 시작한 회차는 `eat-v7`이어도 `project`가 없는 열 때문에 exit 64로 끝난다. 매시 05분
`pg_dump`가 표를 잡고 있으면 마이그레이션이 30분 안팎 기다리므로 멈춤도 그만큼 길어진다.

- **시각.** 동기화가 매시 40분에서 정각 사이에 시작하게 낸다. 과거 기록 mart가 도는 07·12·16·20시는 피한다. 병합하면 릴리스가 자동으로 나가고 병합에서
  promote까지 9~20분 걸리므로(2026-12-23~24 릴리스 7건) 매시 30~40분에 병합한다. auto-merge는 병합 시각을 고를 수 없어 켜지 않는다.
- **운영 호스트가 끊겨 있으면 시각을 고를 수 없다.** 그동안 promote된 릴리스는 다시 연결될 때 한꺼번에 동기화된다. 이때는 아래 확인을 반드시 한다.
- **배포 뒤 확인(읽기 전용).** 마이그레이션 Job이 끝나고 10분 뒤에 조회하고, 나온 줄이 있으면 10분 뒤 한 번 더 본다. 두 번 모두 나온 발행이 멈춘 것이다.
  `status = 'failed'`로 찾으면 나오지 않는다. 없는 열은 계약 위반이 아니라서 발행이 `projecting`이나 `validated`에 남는다.

  ```sql
  begin read only;
  set local statement_timeout = '60s';
  select r.mode, p.status, p.validated_at, p.projection_progressed_at, r.build_sha,
         member.source_release_id, p.run_id as detail_run_id, p.publication_id
    from ingest.publication p
    join ingest.run r using (run_id)
    left join ingest.source_release_run member using (run_id)
   where p.status in ('validated', 'projecting')
     and p.validated_at >= now() - interval '3 hours'
   order by p.validated_at;
  rollback;
  ```

- **멈춘 발행이 있으면 §1.3으로 `project`만 다시 돌린다.** 이미지가 그대로이고 열이 생겼으므로 이어서 발행된다. `source_release_id`가 빈 줄은
  재처리(`replay`) 회차이므로 그 재처리를 새 publication id로 다시 낸다(§1.2). 정시 수집 회차를 그대로 두면 그 회차의 변경이 늦게는 다음 날
  07시 `daily-reconcile`에야 들어온다. 다음 정시 수집은 멈춘 회차가 받은 목록과 견주므로 그 뒤로 바뀌지 않은 공고를 다시 받지 않는다.
  `replay-advance`(§4.9)와 `stale-validated-publication` 경보는 창의 공고가 모두 예전 개정본이라도 가지고 있으면 완결로 보고 넘어간다.

아래 1번부터는 `eat-v8`을 켜는 절차다.

1. **배포와 기본값.** `eat-v8`을 아는 이미지와 마이그레이션이 나간 것을 §2.1의 1번 명령으로 확인한다. 그 뒤 별도 커밋으로
   `infra/base/workflows/workflow-template.yaml`의 `parser-version`을 `eat-v8`로 올리고 `infra/tests/test_workflow_contract.py`의 assert를 함께
   고친다. 이미지보다 먼저 올리면 `unknown-parser-version`으로 멈춘다(EAT-95). 마이그레이션은 이미지보다 늦게 끝나므로 아래가 두 줄을 돌려줄 때만
   기본값을 올린다.

   ```sql
   select table_name, column_name from information_schema.columns
    where table_schema = 'core' and table_name = 'auction_revision' and column_name in ('posted_at', 'actual_opened_at');
   ```

   **기본값을 올리면 `replay-advance`(§4.9)도 `eat-v8`로 돈다.** 막힌 창이 있으면 네 시간 안에 그 창의 관측이 승인 없이 `eat-v8`로 한 번 다시
   읽힌다. 3번의 승인과 별개로 일어나는 정상 동작이고, 그렇게 읽힌 공고는 4번의 수에서 빠진다.
2. **새 공고 확인(읽기 전용).** 기본값을 바꾼 다음 날, `eat-v8`로 읽은 공고에서 채움률과 늦은 정도를 본다. 원천 전수에서는 100% 채워져 있었다. 낙찰까지 난
   공고의 채움률이 99%보다 낮으면 정규화 로그에서 `tolerated-out-of-contract-field`와 `RL_OPNG_HR`을 찾아 어떤 꼴이 왔는지 먼저 본다.
   `parser_version`으로 거르지 않으면 `eat-v7`로 읽은 공고가 섞여 채움률이 낮게 나온다.

   ```sql
   begin read only;
   set local statement_timeout = '60s';
   with latest as (
     select distinct on (r.auction_attempt_id) r.auction_attempt_id, r.normalized_record_id, r.opened_at, r.actual_opened_at, r.source_status
       from core.auction_revision r
      where r.opened_at >= now() - interval '2 days' and r.opened_at < now() + interval '7 days'
      order by r.auction_attempt_id, r.observation_id desc, r.auction_revision_id desc
   )
   select latest.opened_at < now() - interval '3 hours' as opened, source_status, count(*) as notices,
          count(actual_opened_at) as observed,
          percentile_cont(0.5) within group (order by actual_opened_at - latest.opened_at) as median_delay,
          count(*) filter (where actual_opened_at < latest.opened_at) as earlier_than_scheduled
     from latest join ingest.normalized_record n using (normalized_record_id)
    where n.parser_version = 'eat-v8'
    group by 1, 2 order by 1 desc, 3 desc;
   rollback;
   ```

   `opened`가 거짓인 줄이 개찰 전 공고다. 여기에 값이 있으면 그 값의 뜻부터 확인한다. 우리가 가진 원문 전수는 모두 끝난 공고라 개찰 전의 꼴은 이때
   처음 본다. 뜻을 확인하기 전에는 개찰 전 값을 화면에 쓰지 않는다.
3. **다시 읽기는 제품 소유자가 승인한 뒤에만 낸다.** #496은 2026-12-10에 보류됐고(DB 약 3.2GB 증가, 12~16시간) 이 절이 그 보류를 풀지 않는다.
   승인을 받으면 [#496 댓글의 계획](https://github.com/Lamyzm/eat-bid-service/issues/496#issuecomment-7572458482)을 그대로 쓰되 제출 함수의
   `parser-version` 값만 `eat-v6`에서 **`eat-v8`**로 바꾼다. release 13개, 밤 00:37 시작, 동시 3개, 시험 release `d3c541c1` 먼저라는 순서는 같다.
4. **나머지 구간은 공고마다 최신 상세 관측 하나를 release별로 묶는다.** #496의 13개 release가 덮는 공고는 `posted_at`과 `actual_opened_at`도 함께
   채워지므로 다시 내지 않는다. 그 밖의 공고 가운데 어디까지 다시 읽을지는 승인할 때 정한다. 개찰 다시 보기가 보여 줄 가장 이른 날짜부터면 충분하고,
   그 전 공고는 실제 개찰 시각을 비워 둔다. `replay-pipeline`은 workflow 하나에 `source-release-id` 하나만 받으므로 release 수가 곧 workflow 수다.
   먼저 아래로 달마다 낼 공고와 release를 센다. 가장 이른 날짜만 바꾼다.

   ```sql
   begin read only;
   set local statement_timeout = '300s';
   with latest as (
     select distinct on (r.auction_attempt_id) r.auction_attempt_id, r.observation_id, r.normalized_record_id, r.opened_at
       from core.auction_revision r
      where r.opened_at >= '2026-08-31 15:00:00+00' and r.opened_at < now()
      order by r.auction_attempt_id, r.observation_id desc, r.auction_revision_id desc
   ), pending as (
     select latest.opened_at, latest.observation_id
       from latest join ingest.normalized_record n using (normalized_record_id)
      where n.parser_version <> 'eat-v8'
   ), placed as (
     select distinct on (pending.observation_id) pending.observation_id, member.source_release_id
       from pending
       join ingest.source_release_observation member using (observation_id)
       join ingest.source_release release using (source_release_id)
      where release.status = 'sealed'
      order by pending.observation_id, release.sealed_at, member.source_release_id
   )
   select to_char(pending.opened_at at time zone 'Asia/Seoul', 'YYYY-MM') as month, count(*) as to_replay,
          count(placed.source_release_id) as in_sealed_release, count(distinct placed.source_release_id) as workflows
     from pending left join placed using (observation_id)
    group by 1 order by 1;
   rollback;
   ```

   **정시 수집 구간은 이 방법으로 내지 못할 수 있다.** 백필은 한 달이 release 하나지만 정시 수집은 회차마다 release가 하나다. 그래서 2026-09 이후 달은
   공고 수에 비해 `workflows`가 훨씬 클 것으로 본다(2026-12-24에 운영 DB에 연결되지 않아 세지 못했다). 한 밤에 손으로 낼 수 있는 수가 아니면 내지
   말고, 여러 release의 관측을 한 번에 받는 재처리 진입점을 먼저 만든다.

   낼 수 있는 수면 위 SQL의 마지막 `select`만 아래로 바꿔 release마다 `observation-ids-json`에 넣을 값을 만든다. workflow 파라미터 하나는 128KiB를
   넘지 못한다. `bytes`가 120,000을 넘는 release는 목록을 비워 release 전체로 내고(EAT-274), 나머지는 나온 목록을 그대로 넣는다.

   ```sql
   select source_release_id, count(*) as to_replay, octet_length(json_agg(observation_id)::text) as bytes,
          json_agg(observation_id order by observation_id) as observation_ids_json
     from placed group by 1 order by 2 desc;
   ```

5. **잠금과 순서.** `replay-pipeline`은 발행 mutex와 수집 semaphore를 잡지 않아 정시 수집은 그대로 돈다(ADR 0070). 배포나 Argo sync 중에는 내지
   않는다. 예비가격 후보를 옮기는 일(#1293)이 남아 있으면 다시 읽기가 끝난 뒤에 낸다. 다시 읽은 개정본의 후보는 투영이 바로 넣으므로 옮길 것이 없고, 두
   일이 같은 개정본에서 부딪히지도 않는다.
6. **다시 읽은 뒤 확인.** 4번의 첫 SQL에서 다시 낸 달의 `to_replay`가 0에 가까운지 보고, #496 댓글의 월별 채움률 SQL로 품목 코드도 함께 확인한다. 0이 되지
   않은 공고는 격리되었거나 발행에서 제외된 것이다(§4.10). `actual_opened_at`이 빈 공고 수로 세지 않는다. `eat-v8`로 읽었는데 원문에 값이 없는 공고도
   비어 있기 때문이다. mart는 따로 부르지 않는다. 다음 `history-marts`가 최신 해석을 따른다.

### 4.17 결과가 홈에 나오기까지 걸린 시간 재기 (2026-12-24, #1344, ADR 0140)

홈, 전국 현황판, 결과 장부, 개찰 하루는 결과 회차의 발행이 끝나면 다음 요청부터 그 결과를 센다. 회차 요약 build(§4.11)를 기다리지 않는다. 목표는 **결과 회차가 시작한 때부터 홈에
나올 때까지 10분 이내, 평일 09:00~18:00 회차의 95%**다. 열어 둔 화면은 수집 표지를 30초마다 읽어 `visible.resultsThrough`가 앞으로 갔을 때 다시 읽으므로 아래 값에 30초 남짓을 더한다.

- 지난 7일에 결과 회차가 시작해서 발행을 끝내기까지 걸린 시간(읽기 전용). `p95`가 10분 이내인지 본다.

  ```sql
  with finished as (
    select r.started_at, greatest(p.activated_at, p.projection_progressed_at) - r.started_at as elapsed, p.published_count
      from ingest.run r join ingest.publication p using (run_id)
     where r.mode = 'poll-results' and r.status = 'published' and r.ended_at >= now() - interval '7 days'
       and p.status = 'published' and p.published_count > 0
  )
  select (started_at at time zone 'Asia/Seoul')::date as day, count(*) as runs, sum(published_count) as records,
         percentile_cont(0.5) within group (order by elapsed) as p50,
         percentile_cont(0.95) within group (order by elapsed) as p95, max(elapsed) as slowest
    from finished
   where extract(isodow from started_at at time zone 'Asia/Seoul') < 6
     and (started_at at time zone 'Asia/Seoul')::time between '09:00' and '18:00'
   group by 1 order by 1;
  ```

- 지금 서버가 build 밖에서 함께 읽는 발행과 공고의 수. 평일 저녁 20:40 build 직전이 하루에서 가장 많다. 응답에서는 `include=collected`로 물은 홈의 `collected.publicationsAfterBuild`가
  같은 발행 수다. `collected.resultsThrough`는 마지막 정기 결과 발행이 끝난 시각이고, build 뒤에 끝난 발행이 있으면 아래 `last_finished_at`과 같다.

  ```sql
  with active as (
    select coalesce(fill_started_at, started_at) as read_at from mart.build where mart_name = 'org_round_summary' and status = 'active'
  )
  select active.read_at, count(distinct p.publication_id) as publications, count(distinct v.auction_attempt_id) as auctions,
         max(greatest(p.activated_at, p.projection_progressed_at)) as last_finished_at
    from active
    join ingest.run r on r.mode in ('poll-results', 'poll-open', 'daily-reconcile') and r.status = 'published'
     and r.ended_at >= active.read_at - interval '24 hours'
    join ingest.publication p on p.run_id = r.run_id and p.status = 'published'
     and greatest(p.activated_at, p.projection_progressed_at) >= active.read_at - interval '10 minutes'
    left join ingest.publication_record m on m.publication_id = p.publication_id
    left join core.auction_revision v on v.normalized_record_id = m.normalized_record_id
   group by active.read_at;
  ```

- 숫자가 늦으면 `poll-results` 회차가 돌았는지(§4.4), 발행이 `projecting`에 멈췄는지, 회차 요약 build가 밀려 함께 읽을 공고가 쌓였는지 순서로 본다. build가 하루 넘게 밀리면 홈 조회가
  느려진다. 재처리와 백필이 실은 결과는 다음 build가 반영하므로 여기서 재지 않는다.

### 4.18 마감이 가까운 공고에 값이 없다 — `value-pending-near-deadline` (2026-12-30, #1535, ADR 0115)

마감이 12시간 안인 공고 가운데 직전 정규 회차(07~22시 매시 54분, 17:10, 21:10)가 다뤘어야 하는데 활성 값 build에 값이 하나도 없는 것을 센다. 회차 뒤 30분은 기다린다. 공고가 늘어도 다시
알리지 않고, 모두 풀리면 해소를 한 번 알린다. 처음 2주는 보통 등급이라 그동안은 아침저녁 상태 보고에만 다시 실린다(ADR 0115 결정 9).

아래는 정상이라 세지 않는다.

- 그 공고의 지역에 자리가 있는 업체가 없는 때. 값을 계산하지 않는 공고다(ADR 0156 결정 14).
- 값을 받는 업체가 모두 석 달 기록이 모자란 때. 그 업체들은 `mart.learned_pick_value_firm`에 `below-memory-minimum`으로 남아 있다.
- 직전 정규 회차가 시작한 뒤에 발행이 끝난 공고. 22:54 뒤에 올라온 공고는 다음 날 07:54 회차가 처음 다루므로 08:24부터 센다.
- 하한 90%가 아니거나 기초금액이 없거나 취소된 공고. 값 계산과 같은 조건(`learned_pick/target_notice.py`)을 쓴다. 다음 달에 개찰하는 공고도 값 계산의 대상이라 센다.

업체에서 시작하는 일은 세지 않는다. 활성 값 build가 없는 일, build가 다뤘어야 하는데 빠뜨린 업체, 업체 사이에 값 수가 다른 일은 `value-coverage`다. 막 등록한 업체와 새 공고는 5분 회차가 못 다뤄도 다음 정규 회차가 받는다.

값 회차가 실패하면 `cron-workflow` 알림이 먼저 온다. 이 기대는 그 실패가 마감이 가까운 공고까지 이어졌을 때 열린다. 17:10이나 21:10 회차가 두 시간 넘게 밀리면 `learned-pick-value-lag`(§4.12)도 함께 열리며 원인은 같다. 순서대로 본다.

1. 정규 회차와 5분 회차의 최근 결과를 본다. 끝난 회차의 마지막 JSON 한 줄에 `status`와 `reason`이 있다. `nothing-waiting`과 `already-active`는 할 일이 없었다는 뜻이다.

   ```powershell
   argo list -n eatbid --prefix eatbid-learned-pick-values
   argo list -n eatbid --prefix eatbid-learned-pick-waiting-firms
   ```

2. 둘 다 `Pending`이면 mutex `eatbid-mart-build`를 누가 쓰는지 본다(§4.4). 매달 3일 새벽에는 학습이 쓴다.
3. 정규 회차가 성공했는데 공고가 남아 있으면 값 계산이 그 공고를 뺀 것이다. 알림의 `first_auction_attempt_ids`로 공고의 최신 개정본을 읽어 위 조건과 견준다.
4. 원인을 고쳤으면 다음 5분 회차가 기다리는 업체와 공고를 계산한다. 바로 확인하려면 정규 회차를 손으로 한 번 돌린다(§4.12).
