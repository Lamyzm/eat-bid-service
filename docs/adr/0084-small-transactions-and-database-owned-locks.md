# 0084 — 수집 쓰기는 공고 묶음 단위로 짧게 커밋하고, 자물쇠는 DB 연결이 쥐며, 백업은 WAL로 옮긴다

- Status: Proposed
- Date: 2026-12-08
- Supersedes: 채택되면 [ADR 0015](0015-canonical-projection-lineage.md)의 "원자 projection"에서 *발행 하나 = 거래 하나*라는
  거래 경계를 대체한다(발행 검증·봉인 단위는 그대로). [ADR 0069](0069-collection-self-heals-stuck-locks.md) 결정 2(풀기 예약)는
  4단계가 끝나면 되돌리기 조건에 따라 뺀다. [ADR 0070](0070-concurrent-projection-with-reference-locks.md) 결정 4의 남은 Argo
  mutex 둘을 DB 자물쇠로 옮긴다.
- 보충: 백업·복제본의 방식은 ADR 0082 [PR #354](https://github.com/Lamyzm/eat-bid-service/pull/354)(CloudNativePG 전환, Proposed, PR #354)가 소유한다. 이 ADR은 "매시 pg_dump를 없앤다"는
  요구와 순서만 둔다. 느린 질의 관측은 [#346](https://github.com/Lamyzm/eat-bid-service/issues/346)이 소유한다.
- 관련 작업: [#347](https://github.com/Lamyzm/eat-bid-service/issues/347)
- 승인: 대기(사용자 결정 목록은 아래 "정할 것")

## Context

2026-12-08 결과·성적 화면이 장부 조회 32초로 죽었다(#338, 색인으로 응급 처치). 그 뒤 '손으로 하는 운영'을 하나씩 걷어 내다 보니,
배포 쪽은 표준 CI/CD로 풀렸지만(ADR 0081) 나머지는 같은 뿌리에서 나왔다. 수집·백필·재처리·화면 조회·백업이 PostgreSQL 하나를
두고 오래 붙잡고, 그 충돌을 Argo 자물쇠·예약 시각 맞추기·청소 예약으로 막아 왔다.

### 쓰기 경로 진단(코드와 운영 실측, 2026-12-08)

| 단계 | 거래 단위 | 시간(실측·근거) | 잡는 잠금 | 다시 돌리면 | 공개 방식 |
|---|---|---|---|---|---|
| discover | repository 호출 하나 | 짧음 | 행 잠금 없음, 소스 semaphore(Argo) | 같은 숫자 ID manifest | release expected가 됨 |
| capture | 요청 단위 하나(`reserve_capture` `for update` + 요청 단위 advisory lock) | 짧음, 소스 왕복이 지배 | 요청 단위 행, 소스 semaphore(Argo, chunk pod 단위) | 기존 canonical 관측을 돌려줌(resume) | 관측은 공개 전 |
| normalize | 관측 하나 | 짧음 | 관측·record `for update` | 같은 payload는 같은 record | 공개 전 |
| validate | release 하나의 terminal 거래 | 짧음(검사·상태 전이) | release·run `for update` | 같은 category 멱등 | publication validated |
| **project (정시)** | **발행 하나** | 수십~수백 건, 짧음 | publication·run·구성원 `for no key update`, 공유 행 `for key share`(ADR 0070) | 교착 3회 재시도, 발행 단위 멱등 | 거래 끝에 active |
| **project (백필·재처리)** | **발행 하나 = 한 달 창 1만6천~2만 건** | **40~58분 거래**(ADR 0070, replay-advance 주석), 창 하나 100~265분·경합한 날 655분(backfill-advance 주석) | 위와 같음, 1만6천 건을 한 거래가 쥠 | 실패하면 처음부터 | 거래 끝에 active |
| build-marts / history / learned-pick | mart build 하나(채움→검증→활성화) | 미측정(아래 "잴 것") | Argo mutex `eatbid-mart-build` + build 행 `for update` | build 재개 시 부속 행 지움 | 활성 포인터 교체(원자) |
| project-reference / code-vocabulary | 한 거래 | 월 1회 | Argo mutex `eatbid-core-publication` | 멱등 | 거래 끝 |
| db-backup | `pg_dump` 한 스냅숏 | **오늘 11:05~11:34, 30분**(운영 Argo 기록) | 모든 표 ACCESS SHARE + 30분짜리 스냅숏 | 매시 새로 | R2 `backup/` |
| API 읽기 | 요청 하나 | 장부 32~37초(색인 전), 지금 statement_timeout 16초(#337) | 없음(MVCC) | — | — |

긴 거래는 **백필·재처리의 project 하나**뿐이다. 나머지 수집 단계는 이미 요청·관측 단위로 짧다. 그 하나가 "발행 = 한 달 창 =
한 거래"로 정해져서 40~58분 열린다. 1만6천 건을 한 번에 올리면 메모리가 넘쳐 batch로 흘리지만(EAT-94) 같은 거래 안이다
(`core/postgres_repository.py` `project_publication`).

### 증상과 그것을 낳은 설계 결정

| 증상(2026-12-08) | 직접 원인 | 그 원인을 낳은 결정 |
|---|---|---|
| 백필·재처리가 40~58분 거래를 쥔다 | 발행 하나를 한 거래로 투영 | ADR 0015 "원자 projection"을 *거래* 원자성으로 해석. 공고는 서로 독립인데 한 달 창 전체를 한 덩어리로 묶었다 |
| 매시 pg_dump가 배포·마이그레이션과 겹친다 | pg_dump가 30분 동안 모든 표에 ACCESS SHARE를 쥠 → migration `lock_timeout 5s` 실패(v0.1.64~66) | RPO 1시간을 전체 논리 덤프로 채움(EAT-127). WAL 연속 백업은 "이미지 교체가 필요해" 뒤로 미룸(backup-and-restore §1) |
| 장부 조회가 core를 훑어 32초 | `core.auction_revision`(351만 행)에 회차 색인 없음 | 화면 읽기가 core를 직접 집계하는데, 읽기 질의의 계획을 보는 장치(CI·운영)가 없음(#346이 운영 쪽을 다룸) |
| wait 컨테이너가 죽으면 mutex가 영구히 남아 10분마다 청소 | Argo가 죽은 노드의 결과 보고를 마무리하지 않아 자물쇠가 안 풀림(ADR 0069 재현) | **자물쇠를 자원(DB)이 아니라 조정자(Argo)가 쥔다.** 쥔 쪽이 죽어도 조정자는 모른다 |
| 백필 수동 제출 때 entrypoint를 빠뜨리면 수집 semaphore를 다툰다 | WorkflowTemplate 기본 entrypoint가 `scheduled-pipeline`(live key) | 위험한 기본값. 실수가 조용히 성공한다 |
| Argo 동기화가 suspend한 예약을 다시 깨운다 | prod Application이 `selfHeal: true`, CronWorkflow `suspend`는 git 값 `false` | 멈춤을 git 밖(kubectl)에서 바꾸는 명령형 조작으로 함. GitOps에서 그 값은 git이 소유 |
| 끝난 파드가 54일째 남아 있다 | 10-14 백필 회차가 phase `Error`로 끝남. Argo v4.0.8 TTL은 `Failed`에만 `secondsAfterFailure`를 쓰고 `Error`는 `secondsAfterCompletion`만 본다(`gc_controller.go` 265~270행, `WorkflowStatus.Failed()`는 `Phase == Failed`). `podGC: OnPodSuccess`라 실패 파드도 남음 | TTL을 `Failed`/`Succeeded` 둘로만 적음 |

그리고 이 충돌들을 막으려고 쌓인 수동 장치가 있다. 예약 시각을 서로 비켜 두기(백업 :05, 재처리 :25, 감시 3·18·33·48, 과거
mart :40, 학습 값 :10, 자물쇠 풀기 1·11·21…), 자물쇠 풀기 예약(ADR 0069), 마이그레이션 동기화를 "밤 :37~:59 빈틈"에 손으로
하기(runtime §8), 백필을 밤으로 옮겼다 되돌리기(EAT-362), 우선순위로 mart 경합 순서 정하기.

## Decision

1. **발행의 검증 단위와 반영 거래 단위를 나눈다.** 발행(publication)은 지금처럼 release를 봉인·검증하는 단위로 남는다
   (`observed = expected`, 제외 원장, ADR 0061). 그러나 core 반영은 **공고 회차(`AuctionAttempt`) 묶음 단위로 짧은 거래
   여럿**으로 커밋한다. 묶음 하나의 목표는 수 초(예: 회차 200개, 실측으로 정함)다.
   - 원자성의 단위는 공고 회차다. 한 회차의 개정본·기관·명단·낙찰은 한 거래에 함께 들어간다. 정언명령 4가 업무 사실의 중심을
     `AuctionAttempt`로 두므로, 공개된 상태는 언제나 "회차마다 앞뒤가 맞는" 상태다.
   - 진행은 원장에 남는다. `ingest.publication`에 `projecting` 상태와 묶음 체크포인트(마지막으로 반영한 구성원 위치)를 둔다.
     죽으면 다음 실행이 체크포인트부터 잇는다. 묶음 반영은 이미 멱등이다(최신 개정본은 관측 번호 순, ADR 0065, 공유 행은
     `on conflict`·참조 잠금, ADR 0070).
   - 마지막 묶음 뒤 짧은 검증 거래(이미 있는 `verify_published_publication`)가 manifest와 관계 집합을 다시 보고 발행을
     `active`로 올린다. 커버리지 view(ADR 0052)와 백필·재처리 전진은 지금처럼 `active`만 "끝난 창"으로 센다.
   - "기록 없이 사라지는 부분 결과로 공개 뷰를 덮어쓰지 않는다"는 지킨다. 반영 중인 창은 `projecting`으로 기록돼 있고, 부분
     반영된 회차는 각각 완결이다. 바뀌는 것은 "창 전체가 한 순간에 나타난다"는 성질 하나다.
   - 정시 수집의 작은 발행은 묶음 하나로 끝나므로 지금과 같다.
2. **자물쇠는 자원을 가진 쪽이 쥔다.** DB를 지키는 상호 배제는 Argo mutex가 아니라 PostgreSQL advisory lock으로 한다.
   session advisory lock은 연결이 끊기면 서버가 놓는다. 쥔 파드가 어떻게 죽든 죽은 보유가 생기지 않는다.
   - `eatbid-mart-build`: mart 종류별 `pg_try_advisory_lock`. 못 잡으면 history·learned-pick 예약은 "할 일 없음"으로 성공
     종료한다(다음 회차가 따라잡는다. 이미 "반영하지 않은 mart만 만든다"). 정시 수집 DAG의 스냅숏 빌드는 `lock_timeout`을
     둔 대기 잠금을 쓴다.
   - `eatbid-core-publication`(기준정보 투영끼리): 같은 방식.
   - 외부 소스 호출 한도(source semaphore)는 **Argo에 남긴다.** DB가 아니라 eaT를 지키는 자물쇠이고, 파드를 띄우기 전에
     줄을 세우는 것이 Argo synchronization의 본래 용도다. 죽은 보유가 semaphore에서도 생기는지는 4단계 뒤 감시로 본다.
3. **매시 pg_dump를 WAL 연속 백업으로 바꾼다.** 방식은 ADR 0082 [PR #354](https://github.com/Lamyzm/eat-bid-service/pull/354)(Proposed,
   PR #354) 결정 2·3·4를 따른다. CNPG Cluster 한 인스턴스가 Barman Cloud Plugin으로 WAL을 R2에 계속 보관하고, base backup은 주 1회,
   보존은 30일 PITR이다. 매시 pg_dump 예약은 전환 뒤 2주 안정되면 없앤다. 원본에서 다시 만들 수 없는 `app`만 하루 한 번
   `pg_dump --schema=app`로 따로 덤프하고(잠금 몇 초), 읽기 복제본은 노드가 하나인 동안 두지 않는다. 이 ADR이 거기에 기대는 성질은 셋이다. 물리 백업은 표
   잠금을 잡지 않는다. 30분짜리 스냅숏으로 VACUUM을 막지 않는다. RPO가 1시간에서 WAL 한 조각(밤 상한 `archive_timeout`)으로
   준다. `app` 논리 덤프는 작아서 잠금 시간이 짧지만 마이그레이션과 겹칠 수 있으므로 하루 한 번 밤 시각에 둔다.
4. **화면 읽기는 계획이 검증된 질의만 core에 닿는다.** API의 core 직접 읽기(정언명령 1의 역할 모델)는 유지한다. 대신
   - 운영: `pg_stat_statements`·`auto_explain`·경보(#346)와 statement_timeout 16초(#337)를 바닥으로 삼는다.
   - CI: server reader마다 표본 DB에서 `EXPLAIN`을 떠서, 큰 core 표(`auction_revision`·`bid_submission`·`award_decision`)를
     색인 없이 훑는 계획이면 실패하는 검사를 둔다.
   - 여러 공고를 넘나드는 무거운 집계(장부·심화 분석)는 측정해서 웹 예산(3초)을 넘으면 mart로 옮긴다. 미리 다 옮기지 않는다.
   - 읽기 복제본은 지금 두지 않는다. 아래 "기각" 참고.
5. **Argo 위생 셋은 설계가 아니라 설정 오류로 고친다.** 이 ADR의 단계와 무관하게 먼저 할 수 있다.
   - WorkflowTemplate·CronWorkflow TTL에 `secondsAfterCompletion`을 더한다(`Error` 단계 잔해).
   - WorkflowTemplate 기본 `entrypoint`를 일부러 실패하는 안내 단계로 바꿔, entrypoint를 빠뜨린 수동 제출이 수집 semaphore를
     잡지 못하고 즉시 실패하게 한다. 수동 백필은 "백필 전진" 예약이 대신하므로 사람이 제출할 일도 줄어든다.
   - 예약 멈춤은 git으로만 한다(`suspend: true` 커밋. ADR 0081로 병합→운영 16~19분). 급할 때 kubectl로 멈추는 길이 필요하면
     prod Application에 `ignoreDifferences: /spec/suspend` + `RespectIgnoreDifferences=true`를 둔다. 둘 중 무엇을 쓸지는 사용자가 정한다.

## 이전 순서

각 단계는 따로 배포하고 따로 되돌린다. 앞 단계 없이도 뒤 단계가 해롭지 않게 순서를 잡았다.

| 단계 | 무엇을 | 없어지는 수동 장치 | 되돌리기 |
|---|---|---|---|
| 0 | Argo 위생 셋(결정 5) | 54일 잔해 손 청소, "entrypoint 꼭 적기" 주의문, "kubectl suspend는 동기화가 되돌린다" 주의문 | 매니페스트 되돌리기 |
| 1 | 백업을 WAL로(결정 3, CloudNativePG 전환과 함께) | **매시 `:05` 백업 회피 시각**, 마이그레이션 "밤 :37~:59 빈틈" 손 동기화와 auto-sync 껐다 켜기의 큰 몫, `incoming/`→`hourly/` 성공 표식 장치, `backup-freshness`의 덤프 기준 | ADR 0082의 되돌리기를 따른다. 전환 뒤 2주 동안 pg_dump 예약을 함께 둔다 |
| 2 | 묶음 단위 반영(결정 1). 먼저 재처리·백필 경로에만, 정시 수집은 묶음 하나라 동작 같음 | 재처리 `:25`·백필 "밤으로 옮겼다 되돌리기" 같은 시각 조정, `replay_target`의 "validated에 오래 머문 발행 = 멈춤" 판정 시한, "40분 거래 동안 마이그레이션 금지" | `publication_projection_batch_size`를 무한(한 거래)으로 두는 설정 하나. 스키마는 expand–contract로 상태 값만 더함 |
| 3 | mart·기준정보 mutex → advisory lock(결정 2) | Argo mutex 둘, mart 예약 사이 시각 맞추기(:10·:40), mart 경합을 위한 priority 값 | WorkflowTemplate에 mutex를 다시 붙임(코드의 try-lock은 같이 있어도 해롭지 않음) |
| 4 | 자물쇠 풀기 예약 정리 | `eatbid-lock-release`(10분마다)와 그 전용 ServiceAccount, `report-outputs-completed`를 우리가 고치는 일(ADR 0069 결정 2) — 단, semaphore 죽은 보유가 3단계 뒤 30일 동안 0건일 때만 | 예약 되살리기. `stuck-lock` 감시 기대는 남긴다 |
| 5 | 읽기 계획 검사(결정 4)와 측정된 무거운 집계의 mart 이전 | "운영에서 손 EXPLAIN" | 검사 끄기 |

## 후보와 기각

| 후보 | 판정 | 이유 |
|---|---|---|
| **A. 공고 묶음 커밋 + 체크포인트(채택)** | 채택 | 긴 거래의 뿌리만 자른다. 공고가 서로 독립이고 반영이 이미 멱등이라 새 장치가 적다. GitLab batched background migrations, Stripe의 단계적 데이터 이전과 같은 꼴이다 |
| B. staging 표에 반영한 뒤 원자 교체(파티션 ATTACH·표 swap·공개 포인터) | core에는 기각, mart에는 이미 씀 | core는 창마다 따로 떨어진 표가 아니다. 기관·업체·코드값을 모든 창이 함께 쓰고 FK로 묶인다. 월 파티션으로 쪼개면 공유 행과 교차 FK, 재공고 연결(다른 달 회차)을 다시 설계해야 한다. 351만 행·1.4GB 규모에 비해 비용이 크다. "창 전체가 한 순간에 바뀐다"가 꼭 필요해지면 다시 본다. 근소한 차이의 차선이다 |
| C. 수집 쓰기와 화면 읽기를 읽기 복제본으로 분리 | 지금은 기각 | 32GB VM 하나라 같은 호스트에 복제본을 두면 메모리·디스크가 두 배이고 가용성은 그대로다. 32초의 원인은 잠금이 아니라 색인 없음이었다. hot standby에서 긴 읽기는 복제 적용과 충돌하거나(`max_standby_streaming_delay`) `hot_standby_feedback`으로 주 DB의 VACUUM을 막는다. 호스트가 둘이 되면 CloudNativePG ADR에서 다시 본다 |
| D. 자물쇠 대신 DB 작업 큐(`FOR UPDATE SKIP LOCKED`)와 우선순위 | 기각 | Argo가 실행하고 예약한다는 정언명령 9와 겹치는 두 번째 스케줄러가 된다. 우선순위는 Argo `priority`로 이미 있다. 결정 2의 advisory lock이 큐 없이 같은 문제(죽은 보유)를 푼다 |
| E. 현행 유지 + 국소 개선(긴 거래는 밤에, 풀기 예약 유지, 시각 더 정교하게) | 기각 | 지난 석 달 동안 해 온 길이다(EAT-362 밤 이동, EAT-361 풀기, 매니페스트마다 시각 주석). 예약이 하나 늘 때마다 시각표를 다시 짜야 하고, 사고마다 장치가 하나씩 는다 |
| F. Kafka·별도 큐·마이크로서비스 | 기각 | 측정된 처리량 병목이 없다(정언명령 11). 병목은 거래 크기다 |

## 운영 DB에서 재야 할 것

이 세션은 운영 DB를 질의하지 않았다. 아래는 사람이 허락한 뒤 읽기 전용으로 돌릴 질의와 이유다.

1. **긴 거래와 VACUUM 막힘** — 재처리가 도는 시각(:25 뒤)에:
   `select pid, application_name, state, now()-xact_start as xact_age, backend_xmin, age(backend_xmin) from pg_stat_activity where xact_start is not null order by xact_start limit 10;`
   이유: 40~58분 거래와 30분 pg_dump가 xmin을 붙잡아 dead tuple 회수를 막는지(결정 1·3의 근거 강도).
2. **dead tuple과 autovacuum 지연** —
   `select relname, n_live_tup, n_dead_tup, last_autovacuum from pg_stat_user_tables where schemaname in ('core','ingest','mart') order by n_dead_tup desc limit 15;`
   이유: 긴 거래의 비용이 실제 부풀음으로 나타나는지.
3. **묶음 크기 정하기** — 최근 14일 발행의 크기와 검증→활성 시간:
   `select publication_id, published_count, validated_at, activated_at, activated_at - validated_at as to_active from ingest.publication where activated_at > now() - interval '14 days' order by to_active desc limit 20;`
   이유: 회차당 반영 시간으로 묶음 크기(목표 수 초)를 정한다. `activated_at`이 투영 시작 시각인지 끝 시각인지는
   `project_publication` 호출부에서 먼저 확인하고, 아니면 Argo 단계 시간과 맞춰 본다(검증 뒤 대기도 섞인다).
4. **잠금 대기** — 재처리 중 10초 간격 몇 번:
   `select l.locktype, l.mode, l.granted, a.application_name, now()-a.query_start from pg_locks l join pg_stat_activity a using (pid) where not l.granted;`
   이유: 참조 잠금 뒤에도 정시 수집이 기다리는 순간이 있는지(ADR 0070 이후 "0건" 주장 재확인).
5. **mart build 시간** — `select mart_name, status, fill_started_at, fill_finished_at, fill_finished_at - fill_started_at as fill_time, activated_at from mart.build where started_at > now() - interval '7 days' order by fill_time desc nulls last limit 20;`
   이유: mart 채움 거래가 짧은지. 길면 결정 1과 같은 처방이 mart에도 필요하다.
6. **백업 크기와 WAL 생성량** — `select pg_size_pretty(pg_database_size(current_database()));` 와 한 시간 간격
   `select pg_current_wal_lsn();` 두 번의 차이. 이유: WAL 연속 백업의 R2 용량·비용 추정(CloudNativePG ADR에 넘김).

## Consequences

- 재처리·백필이 낮에 돌아도 거래가 수 초라 마이그레이션·색인 생성·VACUUM이 그 뒤에서 기다리지 않는다.
- 반영 중인 창은 화면에서 "일부 회차만 새 파서로" 보일 수 있다. 각 회차는 완결이다. 그 사이 mart 빌드가 돌면 창의 일부만 반영된
  mart가 생기고, 다음 빌드가 따라잡는다. mart build 원장의 `publication_id`는 "마지막으로 active가 된 발행"이 아니라 "본 시점의
  반영 상태"가 된다는 뜻이므로, build 원장에 `projecting` 발행이 있었는지를 남긴다(정언명령 7의 재현성).
- 실패 비용이 줄어든다. 58분째 교착이면 지금은 처음부터 다시 하지만, 묶음이면 묶음 하나만 다시 한다.
- Argo가 보는 것이 줄어든다. "누가 DB를 쓰는 중인가"는 `pg_locks`에서 보이고, Argo 화면의 mutex 대기 줄은 사라진다. 감시의
  `stuck-lock` 기대는 semaphore 몫만 남는다.
- 새 상태(`projecting`)가 생긴다. 커버리지 view, 재처리 대상 고르기, 감시 기대가 그 상태를 알아야 한다.

## 되돌리기 조건

- 2단계 뒤 core 사실이 발행 하나 단위로 어긋나는 사례(검증 거래가 manifest 불일치를 잡음)가 나오면 묶음 크기를 무한으로 되돌리고
  원인을 본다.
- 4단계 뒤 semaphore 죽은 보유가 다시 생기면 풀기 예약을 semaphore 전용으로 되살린다.

## 정할 것(사용자)

1. 반영 중인 창이 화면에 "일부만 새 값"으로 보여도 되는가(결정 1의 유일한 성질 변화). 안 되면 후보 B로 간다.
2. 예약 멈춤은 git으로만 할지, kubectl 멈춤을 Argo CD가 무시하게 할지(결정 5).
3. 단계 순서. 추천은 0 → 1(CloudNativePG와 함께) → 2 → 3 → 4 → 5. 1이 늦어지면 2를 먼저 해도 된다.
4. 운영 DB 질의 1~6을 돌려도 되는가(읽기 전용).

## 출처

- PostgreSQL 16 문서 [pg_dump Notes](https://www.postgresql.org/docs/16/app-pgdump.html): 덤프하는 표마다 ACCESS SHARE를 잡아
  ALTER TABLE 등과 충돌한다.
- PostgreSQL 16 문서 [Advisory Locks](https://www.postgresql.org/docs/16/explicit-locking.html#ADVISORY-LOCKS): session 수준
  advisory lock은 세션이 끝나면 풀린다.
- PostgreSQL 16 문서 [Routine Vacuuming](https://www.postgresql.org/docs/16/routine-vacuuming.html): 오래 열린 거래·스냅숏이
  dead tuple 회수를 막는다.
- PostgreSQL 16 문서 [Hot Standby — Handling Query Conflicts](https://www.postgresql.org/docs/16/hot-standby.html#HOT-STANDBY-CONFLICT).
- PostgreSQL 16 문서 [Table Partitioning — ATTACH PARTITION](https://www.postgresql.org/docs/16/ddl-partitioning.html)(후보 B).
- GitLab 문서 [Batched background migrations](https://docs.gitlab.com/ee/development/database/batched_background_migrations.html):
  큰 데이터 변경을 작은 묶음 거래와 진행 기록으로 나눈다.
- Stripe, [Online migrations at scale](https://stripe.com/blog/online-migrations).
- Argo Workflows [Synchronization](https://argo-workflows.readthedocs.io/en/latest/synchronization/),
  [TTL strategy](https://argo-workflows.readthedocs.io/en/latest/fields/#ttlstrategy),
  v4.0.8 `workflow/gccontroller/gc_controller.go`(TTL 판정)와 `WorkflowStatus.Failed()`.
- Argo CD [Diffing customization — ignoreDifferences](https://argo-cd.readthedocs.io/en/stable/user-guide/diffing/)와
  [Sync options — RespectIgnoreDifferences](https://argo-cd.readthedocs.io/en/stable/user-guide/sync-options/#respect-ignore-difference-configs).
- CloudNativePG [Backup](https://cloudnative-pg.io/documentation/current/backup/)와 barman-cloud plugin(WAL 보관·PITR).
