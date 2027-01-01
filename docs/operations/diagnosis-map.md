---
id: DIAGNOSIS-MAP
status: active
canonical_for: operations-symptom-to-query-map
last_reviewed: 2027-01-01
review_trigger: monitoring-table-or-ingest-lineage-column-change
---

# 진단 지도 — 증상에서 질의로

사람과 에이전트가 같은 자리에서 같은 것을 읽기 위한 지도다. 2026-09-16 사고 조사에서 에이전트가 스키마를
다섯 번 틀리고 나서야 첫 질의를 맞췄다(context 이름, publication의 release 연결, run의 창, 위반의 위치).
그 다섯이 이 문서의 첫 항목이다. 권위는 [`runtime-and-deployment.md`](../architecture/runtime-and-deployment.md)
§8과 [ADR 0054](../adr/0054-violation-ledger-and-renotification.md)·[0055](../adr/0055-source-hold-across-scheduled-runs.md)다.

먼저 `pnpm ops:status`를 친다(`--json`이면 기계가 읽는 꼴). 감시 회차가 마지막으로 돈 시각과 알림 발송 결과, 텔레그램
상태 보고와 같은 판정으로 낸 구획 다섯과 열린 위반, 모드별 7일 수집 회차, 지금 다시 잰 클러스터 판정(노드·배포·실패 회차·
자물쇠)을 한 장으로 낸다. 아래 원장 표를 그대로 보려면 `pnpm ops:status:sql`이다. 그 다음에 여기서 파고든다.

조사는 보기 전용 접속으로 한다([ADR 0154](../adr/0154-read-only-access-for-production-inspection.md)). 클러스터는 문맥 `eatbid-prod-read`, DB는 역할
`eatbid_ops_read`다. 위의 명령과 아래 질의는 모두 이 접속으로 돌고, 접속이 없거나 만료됐으면 명령이 까닭과 `pnpm ops:access`를 알려 준다.
발급·갱신·폐기는 [`accounts-and-secrets.md`](accounts-and-secrets.md) §5가 소유한다.

## 0. 자리

| 무엇 | 값 |
|---|---|
| kubectl context | 조사는 `eatbid-prod-read`, 운영을 바꾸는 명령은 `eatbid-prod` (옛 이름 `eatbid-vm`은 없다) |
| DB 읽기 | `pnpm ops:sql "<sql>"` (긴 질의는 표준 입력으로 준다) |
| 로그 | OpenObserve `/internal/o2`(`eatbid-prod`로 포트포워드 `svc/openobserve 5080`), 스트림 `k8s` |
| API 속도 | `pnpm ops:speed`(아래 "API가 느리다"). 파드 안에서 명령을 실행하므로 이것만 `eatbid-prod`를 쓴다 |
| 대시보드 | Grafana `/internal/grafana`(`eatbid-prod`로 포트포워드 `svc/grafana 80`): 운영 요약, 크롤러 진척, 감시 회차 지표 |
| Argo | `kubectl --context eatbid-prod-read -n eatbid get workflows --sort-by=.metadata.creationTimestamp` |

## 1. 스키마의 함정 다섯

| 틀리기 쉬운 것 | 사실 |
|---|---|
| `ingest.publication.source_release_id` | 없다. publication은 `run_id`로만 이어진다. release는 `ingest.source_release_run(source_release_id, run_id)`를 거쳐 잇는다 |
| `ingest.source_release.run_id` | 없다. 같은 이유로 `source_release_run`을 거친다 |
| `ingest.run.window_start` | 없다. 창은 `ingest.request_unit.request_params ->> 'P_BID_BGNG_DT'`(목록 요청)에서만 파생되고 그 계산은 `ingest.backfill_coverage` 뷰가 소유한다 |
| `monitoring.expectation_violation` | 없다. 열린 위반은 `monitoring.violation where resolved_at is null`(ADR 0054). 2026-09-16 이전에는 R2 JSON에만 있었다 |
| 격리 사유 | `ingest.normalization_attempt.quarantine_reason`(`status = 'quarantined'`). 별도 격리 표는 없다 |

## 2. 증상 → 질의

### "지금 무엇이 열려 있나, 얼마나 오래됐나"

```sql
select violation_key, severity, observation, first_seen_at, now() - first_seen_at as age, last_notified_at, detail
  from monitoring.violation
 where environment = 'prod' and resolved_at is null
 order by first_seen_at;
```

`observation = 'unobserved'`는 그 기대의 평가가 이번 회차에 실패해 상태를 물려받은 것이다. 해소가 아니다.

### "알림이 갔나, 실패했나"

```sql
select n.sent_at, n.kind, n.ok, n.error, v.violation_key
  from monitoring.notification n left join monitoring.violation v using (violation_id)
 where n.environment = 'prod' order by n.sent_at desc limit 30;
```

### "마지막 검사는 언제였나"

```sql
select observed_at, violations_open, backfill_windows_incomplete, check_duration_ms
  from monitoring.round where environment = 'prod' order by observed_at desc limit 5;
```

15분 주기다. 마지막 행이 30분보다 오래됐으면 검사 자체가 멈춘 것이고 Better Stack 심장박동이 밖에서 울린다.

### "어느 창이 막혔나, 왜"

```sql
select window_start, window_end, discovered_ids, captured_ids, normalized_ids, published_ids, failed_publications, is_complete
  from ingest.backfill_coverage
 where not is_complete order by window_start desc;
```

달 전체 창(`window_start`가 1일, `window_end`가 말일)만 전진 대상이다. 하루 창은 poll-open의 것이다.
`failed_publications > 0`인 달 창은 전진이 건너뛰고 replay가 답이다(runbook §4.5).

### "이 창의 run과 격리 사유"

```sql
with w as (
  select distinct sr.run_id
    from ingest.request_unit u
    join ingest.source_release_run sr on sr.run_id = u.run_id
   where u.endpoint = 'bid-list' and u.request_params ->> 'P_BID_BGNG_DT' = '20260301'
)
select r.run_id, r.mode, r.status, r.failure_category, r.workflow_name, r.started_at,
       (select string_agg(reason || ' ×' || c, '; ')
          from (select left(quarantine_reason, 80) as reason, count(*) as c
                  from ingest.normalization_attempt na
                 where na.run_id = r.run_id and na.status = 'quarantined'
                 group by 1 order by 2 desc limit 3) q) as quarantine
  from ingest.run r
 where r.run_id in (select run_id from w)
    or r.run_id in (select p.run_id from ingest.publication p join ingest.source_release_run x on x.run_id = p.run_id
                     where x.source_release_id in (select sr2.source_release_id from ingest.source_release_run sr2 where sr2.run_id in (select run_id from w)))
 order by r.started_at desc;
```

### "소스가 우리를 막고 있나"

```sql
select hold_id, source, reason, detail, held_at, release_after
  from ingest.source_hold where released_at is null and release_after > now();
```

열린 보류가 있으면 전진은 조용히 건너뛰고 poll-open은 소스를 부르지 않고 exit 75로 끝난다(ADR 0055).

### "mart가 왜 크나, 회수가 도나"

```sql
select mart_name, status, count(*), min(retain_until) filter (where retain_until < now()) as oldest_expired
  from mart.build group by 1, 2 order by 1, 2;
```

`superseded`이면서 `retain_until`이 지난 build의 행은 매일 04:30 KST `eatbid-mart-reap`이 지운다(runbook §4.8).
행이 남아 하루를 넘기면 기대 `mart-reap-lag`이 연다. 표 크기는 `pg_total_relation_size('mart.<표>')`이며 지운
뒤에도 파일은 줄지 않는다 — 재사용될 뿐이다.

### "등록 사업장이 값을 받았나"

기대 `value-coverage`(사업장마다 `gap`·빠진 공고 수)와 `value-target-drift`(등록 표와 값 대상 view의 사업장 차이)가 같은 질의를 쓴다. 둘 다 view를 믿지 않고 `app.registered_business`에서 다시 센다(ADR 0119 결정 2). 질의 본문은 `apps/dataplane/src/eatbid/monitoring/value_coverage.py`의 `VALUE_COVERAGE_SQL`·`VALUE_TARGET_DRIFT_SQL`이다. 이 질의는 등록 번호를 읽어 조사용 역할로는 돌지 않으므로, 감시 회차가 15분마다 적는 판정을 읽는다. `detail`에 사업장 번호와 까닭이 있다. `not-in-build`는 값 build가 그 업체를 대상으로 받지 않았다는 뜻이라 먼저 drift와 view 정의를, `missing-values`는 값 계산 로그를 본다.

```sql
select expectation_key, violation_key, observation, first_seen_at, detail
  from monitoring.violation
 where environment = 'prod' and resolved_at is null
   and expectation_key in ('value-coverage', 'value-target-drift')
 order by first_seen_at;
```

이 질의는 업체끼리 견주므로 어느 업체에도 값이 없는 공고는 보이지 않는다. 그 공고는 기대 `value-pending-near-deadline`이 센다(runbook §4.18).
막 등록한 업체는 5분 회차 `eatbid-learned-pick-waiting-firms`가 계산하고, 그 회차가 못 하면 다음 정규 회차가 받는다. 지금 기다리는 업체는 이렇게 본다.

```sql
select t.supplier_party_id, min(t.target_since) as waiting_since
  from app.learned_pick_value_target t
 where not exists (
         select 1 from mart.learned_pick_value_firm f join mart.build b using (build_id)
          where b.mart_name = 'learned_pick_value' and b.status = 'active' and f.supplier_party_id = t.supplier_party_id)
 group by t.supplier_party_id order by waiting_since;
```

### "이 run의 로그"

`ingest.run.workflow_name`이 Argo Workflow 이름이다. OpenObserve `k8s` 스트림에서
`kubernetes_labels_workflows_argoproj_io_workflow = '<workflow_name>'`으로 찾는다. 파드는 성공 즉시 지워지므로
`kubectl logs`는 실패 파드에만 남아 있다. 실행 로그의 R2 사본은 `workflow-logs/YYYY/MM/<workflow_name>/`이다.

### "API가 느리다"

`pnpm ops:speed`가 서버의 `request_completed` 기록을 operation마다 세어 목표(ADR 0125 등급의 p95), 직전 버전과 견준다. 기본은 최근
하루의 지금 버전과 직전 버전이고, 하루 안에 버전이 하나뿐이면 3일까지 넓힌다. 점검 계정의 요청은 `probe_request_completed`로 따로 남아 여기에
들지 않는다(ADR 0151).

| 인자 | 뜻 |
|---|---|
| `--json` | 에이전트가 읽는 꼴 |
| `--over` | 목표를 넘은 operation만 |
| `--limit 10` | 느린 순으로 앞의 10개 |
| `--since 6h` | 기간(1h, 3h, 6h, 12h, 1d, 2d, 3d) |
| `--build <sha 앞자리>[,<비교할 sha>]` | 버전 고르기. `all`이면 기간 전체를 버전 구분 없이 센다 |

- 요청이 20개보다 적은 operation은 `표본 부족`으로 적고 목표를 넘었는지 판정하지 않는다. 그때의 p95는 가장 느린 요청 하나의 시간이다.
- 백분위는 nearest-rank다. 원본 기록을 걸린 시간순으로 늘어놓고 `ceil(요청 수 × 0.95)`번째를 읽으면 같은 값이 나온다.
- 로그인 확인에서 거절된 요청은 걸린 시간을 기록하지 않으므로(`request_rejected`) 표에 없다.
- 로그 저장소의 자격은 root 하나라 PC로 꺼내지 않는다. 명령은 `openobserve-0` 파드 안에서 저장소 실행 파일의 `sql` 하위 명령을 부르고 센
  결과만 받는다. OpenObserve를 올릴 때 이 하위 명령이 그대로인지 `pnpm ops:speed`를 한 번 돌려 확인한다.

### "이 관측의 원본"

```sql
select o.observation_id, o.endpoint, o.fetched_at, b.object_key
  from ingest.raw_observation o join ingest.raw_blob b on b.content_sha256 = o.content_sha256
 where o.observation_id = <id>;
```

`object_key`가 R2 raw 경로다. 원본은 불변이고 재파싱은 `replay-pipeline`이다(runbook §1.2).

## 3. 하지 말 것

- 운영 DB에 쓰지 않는다. 이 문서의 질의는 전부 SELECT이고 조사용 역할에는 쓰기 권한이 없다. 보류·위반·상태를 손으로 고치지 않는다.
- 파드에 들어가 R2를 직접 읽지 않는다. 감시 상태는 표에 있다.
- 질의 결과가 비었다고 정상으로 읽지 않는다. `monitoring.round`의 마지막 시각을 먼저 본다.
