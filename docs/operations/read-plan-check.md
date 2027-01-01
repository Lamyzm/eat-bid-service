---
id: READ-PLAN-CHECK
status: active
canonical_for: server-read-plan-check
last_reviewed: 2026-12-21
review_trigger: reader-scenario-synthetic-volume-or-production-statistics-change
---

# 화면 읽기 계획 검사

ADR 0084 결정 4와 이전 순서 5단계를 구현한 검사다(#375). 화면 reader의 SQL을 운영 규모 통계를 넣은 DB에서
`EXPLAIN`하고, 운영에서 느려질 계획 모양이 새로 생기면 CI에서 막는다. 운영 DB에 손으로 `EXPLAIN`을 던질 일을 없애는 것이
목적이다.

## 무엇을 막나

판정은 계획의 모양과 planner의 예상 행 수로만 한다. 실행 시간은 CI 기계마다 흔들려 기준이 못 되지만, 통계와 설정이 같으면
계획은 결정적이다. 판정 종류는 넷이다. 문턱 값과 그 이유는 `apps/server/fixtures/read-plan/plan-thresholds.ts`에 있다.

| 종류 | 뜻 | 왜 위험한가 |
|---|---|---|
| `seq-scan 표` | 큰 표(운영 행 수 10만 이상)를 처음부터 끝까지 훑는다 | 표가 자랄수록 화면이 같이 느려진다 |
| `index-without-leading-column 표` | 색인의 첫 열 조건 없이 색인을 통째로 읽는다 | 예상 행 수가 작게 나와 숫자로는 안 보인다. 2026-12-08 장부 32초가 이 모양이었다(#338) |
| `large-sort` | 10만 행 이상을 정렬한다 | 화면 조회가 아니라 집계 작업이다. `work_mem`을 넘으면 디스크로 쏟는다 |
| `large-result` | 결과가 5만 행 이상이다 | 화면 한 장에 실을 수 없다. 서버 메모리에서 다시 줄이는 것이다 |

분할 표는 부모 이름으로 묶는다(`core.bid_submission_2026` → `core.bid_submission`). 해마다 분할이 새로 생겨도 판정
열쇠는 바뀌지 않는다.

## 어떻게 도나

`apps/server/src/testing/read-plan.integration.test.ts`가 server 테스트의 한 파일로 돈다. CI는 따로 손대지 않았다. 순서는 이렇다.

1. 일회용 PostgreSQL 16에 마이그레이션을 적용한다.
2. `fixtures/read-plan/synthetic-volume.sql`로 운영의 약 1/100 규모 합성 자료를 채운다. 회차 19,700개, 개정본, 코드 연결,
   명단, 낙찰, mart 요약, 사용자 상태를 넣는다. 코드 체계 ID·연도 비율·상태 분포는 운영을 따른다. 채우기 전에 표마다
   autovacuum을 끈다. 커밋 직후 autovacuum이 끼면 visibility map이 채워진 표만 index-only scan이 싸진다(#1199).
   발행 원장(`ingest.run`·`ingest.publication`·`ingest.publication_record`)도 채운다. 회차 요약 build 뒤에 발행한 정기 수집이 네 번 있어, 회차 요약을 읽는
   질의는 build와 core를 합친 모양으로 계획된다(ADR 0140).
3. `fixtures/read-plan/production-statistics.json`의 운영 통계를 주입한다(`plan-statistics.ts`). PostgreSQL 16에는 통계
   주입 함수가 없어 다음 두 손잡이를 쓴다.
   - 열마다 `n_distinct`를 고정한다.
   - 표마다 `pg_class.reltuples`를 운영 행 수로 바꾼다. `relpages`는 실제 page 수로 둔다.

   planner는 "실제 page 수 × 밀도"로 행 수를 셈하므로 행 수 추정이 운영과 같아진다.

   ANALYZE는 합성 표 전체를 읽는다. 기본 표본(3만 행)보다 큰 표마다 값 가짓수가 적은 열 하나의 통계 목표를 상한으로 올린다.
   무작위 표본이면 돌릴 때마다 MCV·히스토그램이 달라져 같은 코드에서 판정이 뒤집혔다(#1199).
4. `infra/base/app.yaml`의 운영 planner 설정(`effective_cache_size`, `work_mem`)을 연결 설정으로 준다.
5. `fixtures/read-plan/plan-scenarios.ts`의 시나리오마다 실제 reader 클래스를 api 역할로 부른다. postgres.js `debug`
   훅으로 SQL과 인자를 받아 `EXPLAIN (FORMAT JSON, VERBOSE)`를 뜬다.
6. 판정 열쇠를 reader 파일의 waiver와 맞댄다. waiver 밖 위반, 더는 나오지 않는 waiver(낡은 waiver), 도중 실패 가운데 하나라도
   있으면 실패한다.

시험은 넷이다.

- 모든 reader가 waiver 밖 위반 없이 계획된다.
- 같은 DB에서 실제 서버를 띄워 읽기 operation마다 대표 요청을 HTTP로 보내고, 요청당 SQL 수와 추정 읽는 행을 operation 성능 기준과
  맞댄다(ADR 0125). 표본 계정은 자리에 들어 있어 값을 내는 요청이 번호표의 조회까지 모두 지난다(ADR 0156). 기준과 셈은 [operation 성능 기준](operation-budget.md)이 소유한다.
- `drizzle-*-reader.ts` 파일이 새로 생겼는데 시나리오가 없으면 실패한다.
- `auction_revision_attempt_latest_idx`를 일부러 지우면 공고 회차 조회가 막힌다. 12-08 사고 재현이고, 검사가 실제로
  무는지 보는 음성 사례다.

판정 규칙 단위 시험은 `src/testing/read-plan-findings.test.ts`다.

## waiver

예외 ledger를 따로 두지 않는다(ADR 0042). 위반을 받아들일 때는 그 reader 파일 안에 한 줄을 둔다.

```ts
// @plan-waiver seq-scan mart.org_round_summary owner=#375 reason="활성 build 하나가 요약 전부라 시군구 걸러도 표 대부분을 읽음" moveTrigger="운영 평균 3초 초과 또는 요약 행 500만 초과"
```

- 종류와 표는 판정 열쇠와 같아야 한다. `large-sort`·`large-result`는 표 없이 종류만 쓴다.
- `owner`는 이 예외를 거둘 issue다. `reason`은 왜 지금은 괜찮은지 적는다. `moveTrigger`는 언제 mart로 옮기거나 색인을 더할지 적는다.
- 위반이 사라졌는데 waiver가 남으면 실패한다. 고쳤으면 waiver도 지운다.

waiver는 기준선(이 검사를 넣은 시점의 위반)에만 달았다. 새 질의나 바뀐 질의가 새 위반을 내면 waiver를 더하는 대신
색인이나 질의를 먼저 고친다. 그래도 waiver가 필요하면 리뷰에서 그 이유를 본다.

## 로컬에서 돌리기

```powershell
pnpm --dir apps/server exec bun test src/testing/read-plan.integration.test.ts
```

운영 복원본(로컬 `eatbid-restore`)처럼 이미 떠 있는 DB에 판정만 찍어 보려면 이렇게 한다.

```powershell
$env:PLAN_ONLY = "floor-line"; $env:PLAN_VERBOSE = "1"
pnpm --dir apps/server exec bun fixtures/read-plan/plan-report.ts "postgres://..."
```

`PLAN_ONLY`는 reader 경로에 대한 정규식이다. Windows에서 한글 환경 변수는 깨지므로 영문 경로 조각으로 쓴다.

운영 통계를 새로 뜨려면 복원본에 대고 `bun fixtures/read-plan/capture-statistics.ts <url> <출처 설명 파일>`을 돌린다(출처 설명은
UTF-8 파일로 준다 — 명령 인자로 넘기면 한글이 깨진다). 운영 자체에는
직접 붙지 않는다. 표 크기와 열 분포는 원래 세션이 운영에서 읽기 전용으로 떠서 대조했고, 복원본과 약 2% 안에서 같았다.

## 합성 자료가 운영과 같은 판정을 내는가

통계 주입만으로는 page 수와 값 분포의 치우침(MCV)이 운영과 다르다. 그래서 같은 reader를 2026-12-06 운영 백업의 로컬 복원본에
#338 색인을 더한 DB에서도 돌려 판정을 맞댔다.

2026-12-09 대조 결과다. 합성 DB는 문장 70개, 복원본은 68개를 쟀다.

| reader | 운영 복원본 | 합성 DB(CI) |
|---|---|---|
| 아침 갱신 | `large-sort`(약 97만 행), `large-result`(약 32만 행) | `large-result`(약 16만 행) |
| 내 하한 투찰·하한선 자리·지역 분석 | `seq-scan mart.org_round_summary` | 같음 |
| 조건 선택지 | `seq-scan mart.org_round_summary_item` | 없음 |
| 참가 가능 지역 미리보기 | `seq-scan core.auction_revision`·`auction_revision_code_value`, `large-sort`(약 136만 행) | `index-without-leading-column core.auction_revision` |
| 그 밖의 reader(장부 포함) | 없음 | 없음 |

- 합성 DB가 잡는 것은 복원본도 모두 잡는다. 거꾸로 복원본만 잡는 것이 셋 있다. 셋 다 이미 waiver를 단 reader이거나 mart 안의
  표라 CI가 새 위반을 놓치는 자리는 아니다. 참가 가능 지역은 판정 종류만 다르고 "`auction_revision` 전체를 읽는다"는 뜻은 같다.
- 지역 분석은 복원본에서 시나리오 도중 실패한다(`Database ID must be a positive bigint`). 명단이 빈 회차가 지역에 있으면
  `areaFactOf`가 `supplier_party_id ?? "0"`을 ID로 바꾸다 던진다. reader 결함이라 이 검사 범위 밖이고 따로 고친다.
- page 수는 합성이 운영의 약 1/90이다. page 비용을 그만큼 키우는 보정도 시험했지만 판정이 복원본과 더 멀어져 쓰지 않는다.
- 합성 자료를 고칠 때는 이 대조를 다시 한다. `plan-report.ts`를 복원본과 합성 DB 양쪽에 돌려 두 목록을 맞댄다.

## CI 시간

로컬(Windows, Docker Desktop) 기준 `read-plan.integration.test.ts` 한 파일이 약 33초다. 컨테이너 시작, 마이그레이션, 합성 자료
채우기, 통계 주입이 대부분이다. 계획 재기 자체는 시나리오 26개·문장 70개에 2~3초다. server 시험은 CI에서 3조각으로 나뉘어
도므로, 이 파일이 든 조각 하나가 약 30초 늘어난다.

## mart 이전 후보와 측정 계획

ADR 0084 결정 4는 "측정해서 웹 예산(3초)을 넘으면 mart로 옮긴다. 미리 다 옮기지 않는다"고 정했다. 이 검사의 기준선 위반이
측정 대상 후보다. 지금은 후보와 측정 방법만 적고, 옮길지는 운영 측정을 본 뒤 정한다.

| 후보 | 지금 계획에서 본 것(복원본) | 왜 후보인가 |
|---|---|---|
| 아침 갱신(`drizzle-morning-habit-reader.ts`) | 약 97만 행 정렬, 결과 약 31만 행 | core 명단을 여러 달치 모아 서버에서 줄인다. 전형적인 집계 |
| 참가 가능 지역 미리보기(`drizzle-eligibility-area-reader.ts`) | `core.auction_revision`·`auction_revision_code_value` 전체 훑기, 약 137만 행 정렬 | 화면 한 번이 core 큰 표 둘을 통째로 읽는다 |
| 하한선 자리·내 하한 투찰·지역 분석·조건 선택지(`drizzle-floor-line-reader.ts`, `drizzle-my-floor-bid-reader.ts`, `drizzle-area-analysis-reader.ts`, `analysis/…/drizzle-analysis-option-reader.ts`) | `mart.org_round_summary`(약 204만 행)·`org_round_summary_item` 전체 훑기 | 이미 mart지만 활성 build 하나가 요약 전부라 시군구로 걸러도 표 대부분을 읽는다. 옮길 곳이 아니라 mart 안의 색인이나 더 좁은 월별 요약이 처방 후보다 |

측정 방법은 이렇다.

1. #356(`pg_stat_statements`)이 운영에 배포되고 하루 이상 쌓인 뒤, `eatbid_api` 역할의 질의를 평균 실행 시간 순으로
   30개 뽑는다. SQL은 아래에 있고, 읽기 전용이다.
2. 질의 머리(`query_head`)로 위 후보 reader와 짝을 짓는다.
3. 평균이 3초를 넘거나, 최대가 statement_timeout 16초(#337)의 절반을 넘으면 옮긴다. 성수기 하루(공고 최대 117건)에 다시
   본다. 일 평균만 보면 결론이 뒤집힐 수 있다.
4. 옮기면 그 reader의 waiver를 지운다. 검사가 낡은 waiver로 실패해 지우는 것을 잊지 못하게 한다.

```sql
select left(regexp_replace(query, '\s+', ' ', 'g'), 160) as query_head,
       calls, round(mean_exec_time::numeric, 1) as mean_ms, round(max_exec_time::numeric, 1) as max_ms,
       round(total_exec_time::numeric / 1000, 1) as total_s, rows / greatest(calls, 1) as rows_per_call,
       shared_blks_read / greatest(calls, 1) as blks_read_per_call
from pg_stat_statements s join pg_roles r on r.oid = s.userid
where r.rolname = 'eatbid_api'
order by mean_exec_time desc
limit 30;
```

mart 채움의 13~15분 거래(ADR 0084 실측)도 5단계 후보지만 화면 읽기가 아니라 쓰기 경로라 이 검사 범위 밖이다.
