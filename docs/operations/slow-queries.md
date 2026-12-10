---
id: SLOW-QUERIES
status: active
canonical_for: operations-slow-query-response
last_reviewed: 2026-12-10
review_trigger: postgres-logging-or-slow-statement-probe-change
---

# 느린 질의 대응

권위는 [ADR 0082](../adr/0082-postgres-slow-query-visibility.md)다. 이 문서는 텔레그램에 "사용자 화면이 쓰는 DB 질의가
평균 3초를 넘었습니다"(`slow-statement:<queryid>`)가 왔을 때 무엇을 보는지만 적는다.

## 1. 어느 질의인가

알림 맨 아래 줄의 `queryid`와 질의 앞부분이 그 질의다. Grafana `eatbid DB 느린 질의` 대시보드(`/internal/grafana`)의
"감시가 느리다고 판정한 질의" 표에서 질의 글 전체와 누적 호출·평균·최대를 본다.

## 2. 왜 느린가 — 계획은 이미 로그에 있다

손으로 EXPLAIN을 돌리기 전에 OpenObserve(`/internal/o2`, 스트림 `k8s`)에서 찾는다.

```sql
SELECT _timestamp, log FROM "k8s"
 WHERE kubernetes_container_name = 'postgres'
   AND str_match(log, 'duration:')
 ORDER BY _timestamp DESC
```

- `... app=<이름> LOG:  duration: N ms  plan:` 줄 뒤에 같은 pid(`[1234]`)로 이어지는 줄들이 실행 계획이다(auto_explain).
  아직 여러 줄이 한 레코드로 묶이지 않으므로 시각 순으로 이어 읽는다.
- `duration: N ms  statement:`/`execute` 줄이 문장이다. bind 매개변수 값은 일부러 남기지 않는다(`log_parameter_max_length=0`).
  문장 글에 직접 쓴 리터럴은 글과 함께 남는다.
  재현 EXPLAIN의 값은 화면에서 그 요청을 다시 만들어 고른다.
- 16초 `statement_timeout`으로 취소된 질의는 통계와 계획에 남지 않는다. `str_match(log, 'canceling statement due to statement timeout')`
  로 ERROR 줄을 찾고 이어지는 STATEMENT 줄에서 문장을 본다.
- 계획의 `Buffers: shared hit=… read=…`에서 `read`가 크면 캐시 밖(디스크) 읽기다. 같은 질의가 빠를 때와 느릴 때를 가르는
  것이 이것이다(2026-09-19 꼴). 노드별 시간은 일부러 남기지 않는다(`log_timing=off`). 실제 행 수(`actual rows`)와 추정
  행 수의 차이, `Seq Scan`·역방향 색인 전체 훑기(2026-12-08 꼴)를 본다.

## 3. 판정의 뜻

- 판정은 15분 감시 회차 사이의 **창 평균**이다. 누적 평균이 높아도 고친 뒤의 창이 빠르면 풀린다.
- 그 질의가 이번 창에 한 번도 불리지 않았으면 판정을 잇는다. 다시 불려 빨라져야 "해소" 알림이 온다. 단, 마지막 호출 뒤
  24시간 불리지 않으면 잇지 않고 해소된다. 질의를 고쳐 배포하면 queryid가 바뀌므로 옛 위반은 하루 뒤 이렇게 닫힌다.
  하루보다 드물게 불리는 느린 질의는 해소 뒤 다음 호출에 다시 열린다. 같은 queryid가 열림·해소를 되풀이하면 이 경우다.
- `eatbid_api`(제품 요청)만 판정한다. 수집·mart 빌드·백업 질의는 로그와 대시보드의 "한 번이라도 3초를 넘은 질의"에만
  남는다.
- postgres 재시작 직후에는 `shared_buffers`가 비어 한동안 캐시 밖 읽기로 느려질 수 있다. 재시작 시각과 겹치면 다음 창에서
  풀리는지 먼저 본다.

## 4. 감시 자체가 실패할 때

`slow-statement:check-failed`가 열려 있으면 probe가 통계를 못 읽은 것이다. detail에 원문 오류가 있다.

| 오류 | 뜻 | 할 일 |
|---|---|---|
| `relation "public.pg_stat_statements" does not exist` | 확장이 없다 | bootstrap 누락(`infra/product/secret-contract.md`) |
| `pg_stat_statements must be loaded via "shared_preload_libraries"` | postgres가 새 인자로 재시작되지 않았다 | `infra/base/app.yaml` 인자가 운영 파드에 반영됐는지 확인 |
| `permission denied for view pg_stat_statements` | provisioning이 권한을 안 세웠다 | `eatbid-db-provisioning` Job 결과 확인 |
| `PermissionError: 감시 역할에 pg_read_all_stats가 없어 …` | 감시 역할이 남의 질의를 못 읽는다(그대로 두면 0건으로 보인다) | `eatbid-db-provisioning` Job 결과 확인 |

## 5. 출처

- https://www.postgresql.org/docs/16/auto-explain.html
- https://www.postgresql.org/docs/16/pgstatstatements.html
