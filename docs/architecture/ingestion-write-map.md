---
id: INGESTION-WRITE-MAP
status: active
canonical_for: dataplane-write-targets-and-boundaries
last_reviewed: 2026-12-24
review_trigger: dataplane-write-target-or-transaction-boundary-change
---

# 수집 쓰기 지도

이 문서는 "어느 수집 단계가 R2와 어느 표에 무엇을 어떤 경계로 쓰는가"에 답한다. 3절의 모듈별 표는
`tools/architecture/check-write-map.mjs`(architecture gate `write-map`)가 dataplane 소스의
`insert into`·`update`·`delete from`·R2 `put_object` 대상과 대조한다. 새 표에 쓰기 시작하거나 쓰기를
없애면 같은 커밋에서 그 표를 고쳐야 gate가 통과한다. 표·컬럼·외래키의 현재 모양은
[생성된 ERD](generated/)가 보여 주며 `pnpm architecture:erd:write`로만 갱신한다.

## 1. 저장 위치는 여섯 곳이고 각각 이유가 있다

| 저장 위치 | 무엇을 담는가 | 왜 따로 두는가 | 근거 |
|---|---|---|---|
| R2 `raw/{source}/{endpoint}/{sha256}.{xml\|txt}.gz` | 소스가 보낸 바이트 그대로. 내용 주소라 같은 바이트는 한 객체다 | 파서가 틀려도 원본에서 다시 만든다. DB 기록보다 먼저 쓴다 | AGENTS 1·3, ADR 0010 |
| PostgreSQL `ingest` | run·요청 단위·관측·정규화 시도(격리 포함)·발행 manifest·release 봉인 | "무엇을 언제 관측했고 무엇을 공개해도 되는가"의 장부. 부분 결과가 공개되지 않게 막는 gate가 여기 산다 | ADR 0014, 0025 |
| PostgreSQL `core` | 해석된 업무 사실(attempt·revision·기관·명단·낙찰·업체·코드) | 봉인·검증된 publication만 한 transaction으로 앉힌다 | ADR 0015, 0033, 0035, 0038 |
| PostgreSQL `mart` | 결정 화면용 파생 표와 build ledger | 언제든 다시 만들 수 있고 활성 포인터 교체가 원자다 | ADR 0011, 0034 |
| PostgreSQL `app` | 사용자·workspace·등록 사업자 | API만 쓴다. 수집기는 닿지 않는다 | ADR 0032 |
| PostgreSQL `monitoring` | 감시 회차마다 남기는 모양 지표(`round`) | 진실 원천이 아니라 관측의 기록이다. 판정은 기대(expectations)가 하고 이 표는 사람이 보는 선이라 넷과 따로 둔다 | ADR 0046 결정 4, EAT-227 |

`core.code_scheme`은 마이그레이션 seed(`packages/db/src/seeds/code-schemes.ts`)만 쓰고 수집기는 읽기만
한다. 수집기가 `app`에 쓰는 경로는 없다.

## 2. 단계별 흐름과 경계

CLI 명령 하나가 Argo `WorkflowTemplate`의 task 하나다([runtime-and-deployment.md](runtime-and-deployment.md) §2).
`ingest` 표는 schema 접두사를 생략했다.

| 단계 (CLI) | 쓰는 곳 | transaction·잠금 경계 | 지키는 조건 | 근거 |
|---|---|---|---|---|
| `discover` | R2 목록 page, `run`(발견 run과 상세 run), `request_unit`, `raw_blob`·`raw_observation`, `source_release`(+`_dataset`·`_run`·`_observation`), 실시간 모드면 `attempt_first_seen` | repository 호출 하나가 짧은 transaction 하나다. 목록 page는 R2 put이 끝난 뒤에만 관측으로 기록된다. 상세 재호출 대상은 마지막 봉인 release와 대조해 좁힌다 | 발견한 숫자 ID manifest가 release의 expected가 된다 | ADR 0010, 0025, 0037 |
| `capture` | R2 상세 응답, `raw_blob`·`raw_observation`, `request_unit`(예약·해제), `run`(실패 종료), `source_release_observation`, `source_release_dataset`(진행 수) | `reserve_capture`가 request_unit과 run을 `for update`로 잠근다. 같은 단위를 다시 돌리면 기존 canonical 관측을 돌려주고 소스를 부르지 않는다(resume). chunk pod 단위이며 소스 semaphore로 직렬이다 | 요청 단위당 canonical 관측 1건 | ADR 0010, 0014, EAT-122 |
| `normalize` | `normalization_attempt`, `normalization_attempt_record`, `normalized_record` | 관측·publication record·request unit·blob을 `for update`로 잠근 한 transaction. 파싱 실패는 status `quarantined`와 사유를 가진 attempt 행이며 record를 만들지 않는다 | attempt는 run 범위이고 같은 payload는 같은 record다 | ADR 0014, 0038 |
| `validate` | `source_release`(sealed 또는 failed)·`run`, `publication`·`publication_record`·`publication_exclusion` | 봉인이 먼저다. READ COMMITTED terminal transaction에서 release를 `for update`로 잠그고 `observed = expected`, `normalized + quarantined = observed`를 검사한다. 그다음 run을 잠그고 publication을 pending에서 validated 또는 failed로 옮긴다. 레코드 범위 격리가 허용 수 안이면 validated와 같은 transaction에서 격리마다 `normalize` 단계 제외 한 행을 적고 발행·run의 `excluded_count`를 원장 행 수와 맞춘다. failed면 그 category가 exit code다. 끝으로 따로 연 terminal transaction에서 같은 모드의 앞선 끊긴 `planned` release와 열린 run을 닫으며, 이 닫기가 실패해도 발행은 그대로 간다 | 격리가 있어도 관측 집합은 완결된다. `expected = normalized + excluded`이고 원장에 없는 결손은 없다 | ADR 0025, 0061, 0135, EAT-122 |
| `fail-release`(운영자) | `source_release`(failed), `run`(닫힘) | 같은 terminal transaction. planned만 대상이고 같은 category 재실행은 멱등이다 | 어떤 단계도 자동으로 여기 오지 않는다. 끊긴 정시 회차는 다음 회차의 `validate`가 같은 거래로 닫는다(ADR 0135) | EAT-122, [runbook §4.3](../operations/collection-runbook.md) |
| `project` | `publication`(active 또는 failed)·`run`, `core.organization`·`organization_identifier`·`auction_attempt`·`auction_attempt_link`·`auction_revision`·`auction_organization`·`auction_revision_code_value`·`code_value`·`code_label_observation`·`bid_submission`·`award_decision`·`reserve_price_draw`·`source_supplier_account`·`supplier_party` | publication과 run, 공고 topology, manifest 구성원을 순서대로 잠근 한 transaction. Argo mutex 없이 동시에 돌고, 공유 행은 참조 잠금으로만 잠근다(ADR 0070). 실패 기록은 별도 연결로 남겨 되감기에서 살아남는다. 성공 뒤 web cache 무효화 요청은 부수 효과이며 성공 조건이 아니다 | 잠근 행 집합이 manifest와 같고 관계 집합을 검증한다 | ADR 0015, 0033, 0036, 0038 |
| `build-marts` | `mart.build`(ledger)·`build_coverage`·`org_round_summary`·`win_rate_distribution_monthly`·`open_auction_snapshot`·`open_auction_snapshot_item`(스냅샷 행의 품목 원자 다리표)·`org_round_summary_item`(회차 요약 행의 품목 원자 다리표)·`open_auction_snapshot_item_reading`·`org_round_summary_item_reading`(품목 칸이 빈 공고의 제목을 낱말 표로 읽은 품목, ADR 0138)·`build_item_words`(그 build가 글을 읽은 표의 버전)·`build_vocabulary_gap`(어휘 밖 조각·모르는 낱말과 행 수), 그리고 스냅샷이 가리킬 `core.auction_attempt` 행 보장 | mart마다 build 행을 `for update`로 잡고 채움 → 검증 → 활성화 순서다. 활성화는 같은 mart의 active를 superseded로 바꾸고 verified를 active로 올리는 한 commit이다. Argo mutex `eatbid-open-snapshot-build`. 새로 지어도 같은 스냅샷이면 활성 build를 최대 25분 그대로 쓰고 아무것도 쓰지 않는다 | 활성 포인터 교체가 원자이고 stale은 정상이다 | ADR 0011, 0034, 0133 |
| `build-history-marts`(예약) | `build-marts`와 같은 저장소·빌더로 회차 요약·품목 다리표·읽어 낸 품목·낙찰률 분포·참가제한지역 회차와 build별 부속 표를 쓴다. `--set firm`(밤 예약 `eatbid-firm-marts`)이면 업체 회차 mart만 쓴다. 스냅샷은 쓰지 않는다 | 원장에서 최신 발행과 mart별 활성 build를 한 읽기 transaction으로 본 뒤, 그 발행을 아직 반영하지 않은 mart만 `build-marts`와 같은 채움 → 검증 → 활성화로 만든다. Argo mutex `eatbid-mart-build`(발행 DAG의 스냅샷과 같다) | 새 발행이 없으면 아무것도 쓰지 않고 성공한다. build의 `publication_id`는 반영한 마지막 발행이다 | ADR 0034, 0060 |
| `reap-marts`(예약) | `mart.org_round_summary`·`win_rate_distribution_monthly`·`open_auction_snapshot`·`learned_pick_value`(행 삭제; 스냅샷·회차 요약의 품목 다리표와 읽어 낸 품목은 FK cascade로 함께), `build_coverage` | build 하나가 transaction 하나다. `retain_until`이 지난 `superseded` build만 고르고 build 원장 행은 남긴다. mutex 없음 — superseded는 종착 상태라 활성화와 같은 행을 다투지 않고, 표의 trigger가 build 상태로 다시 거른다 | ADR 0034가 허용한 유일한 공개 mart 행 삭제다. 회수 여부는 원장 열이 아니라 "행이 없다"로 파생된다 | ADR 0034, EAT-254 |
| `backfill-reserve-price-draws`(운영자) | `mode=copy`일 때만 `core.reserve_price_draw`(공고마다 가장 새 개정본, 줄이 없는 것만), 처음 보는 뽑힘 표시의 `core.code_value`. 기본인 `mode=count`는 쓰지 않는다 | 공고 id 범위 5,000개 하나가 transaction 하나다. 줄이 있으면 건드리지 않는다. mutex 없음 — 투영도 같은 줄을 `on conflict do nothing`으로 넣어 먼저 넣은 쪽이 남는다. 예약하지 않고 사람이 승인을 받아 한 번 제출한다 | 봉인된 정규화 본문의 `reservePriceDraw`만 읽고 원문을 다시 해석하지 않는다. 투영이 넣는 줄과 같다. 번호·배율·금액에 빈 칸이 있으면 그 묶음에서 멈춘다 | ADR 0134, #1293 |
| `learned-pick-values`(예약) | `mart.build`(ledger)·`mart.learned_pick_value`·`mart.learned_pick_value_firm` | 계산 대상 view·계정의 자리·활성 모형을 한 읽기 transaction으로, core 지난 시장과 자리 지역에 열린 대상 공고를 한 반복 가능 읽기 전용 스냅숏으로 읽은 뒤, 활성 값 build에서 규칙·관측 입력이 같은 줄을 모형이 달라도 읽어 오고 나머지만 활성 모형으로 계산한다. 쓰기는 일반 mart와 같은 개시(멱등 키 `for update`) → 채움 → 재검증 → 활성화이고 부속 표(보유율·제외)는 쓰지 않는다. 값 줄과 대상 업체마다의 결과(`computed`/`below-memory-minimum`)는 한 채움 transaction이다. Argo mutex `eatbid-mart-build` | 멱등 키는 (입력 발행, 모형 build, 대상 업체 집합)이다. 활성 build가 같은 발행·모형·대상이고 새로 만들 줄이 없으면 쓰지 않고 성공하고, 그렇지 않으면 키에 직전 활성 build를 실어 대상이 A → B → A로 돌아와도 물린 build와 겹치지 않는다. 모형·대상 업체·발행이 없으면 쓰지 않고 성공한다. 모형과 지난 시장이 같으면 옮긴 줄이 섞인 build와 모두 계산한 build의 줄은 `computed_in_build_id`를 빼고 같다. `learned-pick-waiting-firms`(5분마다)는 같은 명령을 `--only-if-waiting`으로 부른다. 활성 build에 없는 대상 업체도 옮겨 적을 줄이 없는 대상 공고(새 공고·정정된 공고)도 없으면 아무것도 쓰지 않고, 이어서 실패하면 같은 발행 동안 failed build 하나를 갈아 끼운다. 새 발행이 오면 키가 달라져 하나가 더 남는다(#1535) | ADR 0034, 0076, 0089, 0148 |
| `learned-pick-model-import`(운영자) | `mart.build`(ledger)·`mart.learned_pick_model` | 이미지에 실린 연구 동결 모형의 바이트 지문을 메타와 맞춘 뒤 같은 개시 → 채움 → 재검증 → 활성화로 한 줄을 쓴다. 물린 모형 build는 회수 시한을 두지 않는다 | 같은 모형을 같은 발행에 다시 올리면 같은 build다. 운영 DB 쓰기라 사람이 정한 뒤에만 부른다 | ADR 0076 2026-12 한시 보완 |
| `value-check-replay`(예약) | `mart.build`(ledger)·`mart.value_model_score`·`mart.value_model_score_target` | app 확인 대상과 활성 성적을 한 읽기 transaction으로 읽어 대기 줄 하나를 고른다. 할 일이 없으면 쓰지 않고 끝난다. 개시 transaction에서 계산할 대상의 기록 줄(걸린 초 0)을 함께 넣고, core 지난 18달을 한 반복 가능 읽기 전용 스냅숏으로 읽은 뒤 달마다 B0·K2를 재생한다. 채움 transaction 하나가 앞 활성 build의 남길 대상 줄을 계보 열째 옮기고 새 대상 줄을 넣고 걸린 초를 고친다 → 재검증(줄·대상 수를 다시 셈) → 활성화. app은 쓰지 않는다. Argo mutex `eatbid-mart-build` | 멱등 키는 (입력 발행, 규칙 판, 계산 대상·옮길 대상·뺄 대상·직전 활성 build·재생 첫 달, 활성 build 뒤에 실패한 build가 있으면 그 번호)이다. 실패한 build는 원인 분류와 함께 그 대상의 마지막 계산 상태로 남는다. DB 일시 오류만 모두 세 번까지 새 build로 다시 계산한다(ADR 0123 보완). 물린 성적 build는 회수 시한을 두지 않는다 | ADR 0034, 0090 결정 6·8 |
| `value-check-model-archive`(운영자) | `mart.build`(ledger)·`mart.learned_pick_model` | 이미지에 실린 연구 달별 K2 모형을 지금 달 올리기와 같은 검사·개시 → 채움 → 재검증으로 쓰되 활성화하지 않는다(`verified`로 남음). 같은 sha256의 모형 build가 이미 있으면 쓰지 않는다 | 값 계산은 활성 모형만 읽으므로 지금 값의 모형을 바꾸지 않는다. 운영 DB 쓰기라 사람이 정한 뒤에만 부른다 | ADR 0090 결정 6 |
| `replay` | `run`(replay)·`replay_input`·`publication`, 그 뒤 `normalize`·`validate`·`project`와 같은 표 | 봉인된 release의 얼린 관측 manifest만 받는다. 같은 run 정체성으로 다시 실행하면 저장된 상태를 검증하고 이어 간다 | 재실행이 멱등이다 | ADR 0014, 0015 |
| `capture-reference` | R2 코드 파일, `run`·`request_unit`·`raw_blob`·`raw_observation`, `source_release`(+`_dataset`·`_run`·`_observation`) | `capture`와 같은 저장 경계이되 파일 하나가 release 하나이며 즉시 봉인한다 | 파일 = release | ADR 0035 |
| `project-reference` | `core.code_release`·`code_release_member`·`code_value`·`code_label_observation` | 한 transaction. Argo mutex `eatbid-core-publication`으로 기준정보 투영끼리만 줄을 선다(공고 투영과는 `on conflict`와 참조 잠금으로 함께 쓴다, ADR 0070) | 활성 code release는 하나다 | ADR 0035 |
| `capture-code-vocabulary` | R2 eaT 코드목록 응답, `run`·`request_unit`·`raw_blob`·`raw_observation`, `source_release`(+`_dataset`·`_run`·`_observation`) | `capture`와 같은 저장 경계이되 왕복 하나가 release 하나다. 응답 모양 검사는 raw 보존 뒤·봉인 전에 한다 | 왕복 = release | EAT-187 |
| `project-code-vocabulary` | `core.code_value`(유효기간·사용 여부)·`code_label_observation` | 한 transaction. Argo mutex `eatbid-core-publication`으로 기준정보 투영끼리만 줄을 선다(ADR 0070). `code_release`를 만들지 않는 이유는 mart 지역 축이 release의 존재를 체계 전환 신호로 읽기 때문이다 | 라벨의 증거는 그 코드목록 관측이다 | EAT-187, ADR 0034 |

## 3. 모듈별 쓰기 대상

검사기가 읽는 표다. 같은 모듈이 여러 단계에 나오면 합집합이 그 모듈의 대상이며, 모듈 경로는
`apps/dataplane/src/eatbid/` 기준이다.

| 단계 | 모듈 | 쓰는 곳 |
|---|---|---|
| discover | `ingest/postgres_run_planning.py` | `ingest.run`, `ingest.request_unit` |
| discover | `ingest/postgres_release_repository.py` | `ingest.source_release`, `ingest.source_release_dataset`, `ingest.source_release_run`, `ingest.source_release_observation` |
| discover | `ingest/postgres_first_seen.py` | `ingest.attempt_first_seen` (실시간 모드가 목록을 다 읽고 닫힌 뒤 처음 본 공고만 한 문장으로 적는다. 이미 본 공고는 덮지 않는다, ADR 0115 결정 2) |
| watch-tick, watch-close, watch-pause | `ingest/postgres_watch.py` | `ingest.watch_tick` (감시 회차마다 결과 한 줄, 같은 Workflow uid는 한 번), `ingest.watch_control` (멈춤·풀기는 watch-pause, 사람 확인은 watch-pause --ack, 물러서기 시작은 보류 경로만 쓴다), `ingest.attempt_watch_call` (raw가 저장되고 공고 단위 원인이 붙은 감시 run의 키만 하나씩 센다, 같은 run은 한 번), `ingest.run` (새 공고 없는 회차의 기대 0건 상세 run을 published로 닫는다. 20분 정리와 watch-close는 그 uid·그 시각 이전의 열린 감시 run만 failed로 닫고, planned release는 release 봉인 줄의 잠금 실패 닫기로 넘긴다. 수집 단계의 쓰기는 각 명령의 줄이 소유한다). ADR 0115 결정 3, #806, #636 |
| discover, capture | `ingest/postgres_repository.py` | `ingest.raw_blob`, `ingest.raw_observation`, `ingest.request_unit`, `ingest.run` |
| capture | `ingest/postgres_hold_repository.py` | `ingest.source_hold` (소스가 우리를 막았을 때의 결정 "언제까지 부르지 않는다". 사실이 아니라 결정이라 뷰로 파생할 수 없다. discover·next-backfill-window는 읽기만 한다, ADR 0055) |
| discover, capture, capture-reference, capture-code-vocabulary | `storage/r2_store.py` | `R2 raw/{source}/{endpoint}/{sha256}.{xml\|txt}.gz` |
| check-expectations | `monitoring/store.py` | `R2 monitoring/{환경}/expectation-state.json` (ADR 0054 이후 쓰지 않는다. 표가 비어 있을 때 한 번 읽어 이관하는 원본으로만 남았다) |
| check-expectations | `monitoring/ledger.py` | `monitoring.violation`, `monitoring.notification` (위반의 수명과 보낸 통. 열린 행은 환경·키당 하나, 해소 행은 이력으로 보존, 전송 실패도 행. ADR 0054) |
| check-expectations | `monitoring/operator_alerts.py` | `monitoring.notification` (운영 알림 new_customer·operator_morning의 보낸 통. 새 고객은 사건 번호 열로 두 번 보내지 않는다. 읽는 운영 사건 표는 서버가 쓰고 감시는 SELECT만 한다, ADR 0089 결정 10) |
| check-expectations | `monitoring/round.py` | `monitoring.round` (회차당 한 행의 모양 지표. 판정·알림이 끝난 뒤 쓰며 알림의 근거가 아니다, EAT-227) |
| capture, validate | `ingest/postgres_release_guards.py` | `ingest.source_release_observation`, `ingest.source_release_dataset` |
| normalize, replay | `ingest/postgres_normalization_repository.py` | `ingest.normalization_attempt`, `ingest.normalization_attempt_record`, `ingest.normalized_record` |
| validate, replay | `ingest/postgres_publication_repository.py` | `ingest.publication`, `ingest.publication_record`, `ingest.run` |
| validate, replay | `ingest/postgres_publication_exclusion.py` | `ingest.publication_exclusion`, `ingest.publication`, `ingest.run` (검증을 통과한 발행의 정규화 단계 제외 원장과 두 제외 수. 원장 행 수와 두 수가 같은지 같은 transaction에서 다시 센다, ADR 0061) |
| validate, fail-release, capture-reference, capture-code-vocabulary | `ingest/postgres_release_sealing.py` | `ingest.source_release`, `ingest.run` |
| replay | `ingest/postgres_replay_repository.py` | `ingest.run`, `ingest.replay_input`, `ingest.publication` |
| project, replay | `core/postgres_repository.py` | `ingest.publication`, `ingest.run` |
| project, replay | `core/postgres_projection_progress.py` | `ingest.publication` (회차 묶음 반영의 projecting 전이와 체크포인트, ADR 0084 결정 1) |
| project, replay | `core/postgres_projection_writer.py` | `core.organization`, `core.organization_identifier`, `core.auction_attempt`, `core.auction_revision`, `core.auction_organization`, `core.auction_revision_code_value` |
| project, replay | `core/postgres_lineage_writer.py` | `core.auction_attempt_link`, `core.auction_attempt` |
| project, replay | `core/postgres_roster_writer.py` | `core.bid_submission`, `core.award_decision` |
| project, replay | `core/postgres_reserve_price_writer.py` | `core.reserve_price_draw` |
| backfill-reserve-price-draws | `core/reserve_price_backfill.py` | `core.reserve_price_draw` (표가 생기기 전에 공개한 공고의 추첨 후보를 정규화 기록에서 옮기는 일회성 이행, ADR 0134) |
| project, replay | `core/postgres_supplier_writer.py` | `core.source_supplier_account`, `core.supplier_party` |
| project, replay, project-reference, project-code-vocabulary, backfill-reserve-price-draws | `core/postgres_code_values.py` | `core.code_value`, `core.code_label_observation` |
| project-reference | `core/code_release_projection.py` | `core.code_release`, `core.code_release_member` |
| project-reference, project-code-vocabulary | `ingest/postgres_run_closure.py` | `ingest.run` (발행 단계가 없는 두 lane의 run을 투영이 끝난 자리에서 published로 닫는다, EAT-234) |
| project-code-vocabulary | `core/code_vocabulary_projection.py` | `core.code_value`, `core.code_mapping` (소스가 코드목록에서 말한 상위 코드를 parent 관계로. 시군구 → 시도, EAT-260) |
| build-marts, build-history-marts | `mart/postgres_repository.py` | `mart.build`, `mart.build_coverage`, `mart.build_exclusion_month`, `mart.build_stale_auction`, `mart.build_vocabulary_gap`, `mart.build_item_words`, `mart.eligibility_area_period_summary`, `mart.firm_period_summary` (재개할 때 이전 부속 행·함께 채운 표의 행을 지운다) |
| build-marts, build-history-marts | `mart/build_coverage.py` | `mart.build_coverage` |
| build-marts, build-history-marts | `mart/build_exclusion.py` | `mart.build_exclusion_month`, `mart.build_stale_auction` (발행 제외 원장 전체에서 파생한 달별 제외 수와 최신 관측 미반영 공고, EAT-295, ADR 0061) |
| build-marts, build-history-marts | `mart/org_round_summary.py` | `mart.org_round_summary`, `mart.org_round_summary_item` |
| build-marts, build-history-marts | `mart/eligibility_round.py` | `mart.eligibility_round` (참가제한지역 회차 줄, ADR 0121 결정 1) |
| build-marts, build-history-marts | `mart/eligibility_round_summary.py` | `mart.eligibility_area_period_summary` (같은 build의 회차 줄을 고정 기간으로 미리 센 값) |
| build-marts, build-history-marts | `mart/firm_round.py` | `mart.firm_round_entry` (업체 상세의 공고×업체 이력 줄, ADR 0099. 밤 업체 예약만 만든다) |
| build-marts, build-history-marts | `mart/firm_period.py` | `mart.firm_period_summary` (같은 build의 업체 줄을 지난달까지 12달로 업체마다 미리 센 값, ADR 0157) |
| build-marts, build-history-marts | `mart/item_bridge.py` | `mart.build_vocabulary_gap` (스냅샷·회차 요약 빌더가 넘긴 다리표 insert를 실행하고 어휘 밖 조각을 센다, EAT-256) |
| build-marts, build-history-marts | `mart/item_reading.py` | `mart.open_auction_snapshot_item_reading`, `mart.org_round_summary_item_reading`, `mart.build_item_words` (품목 칸이 비었거나 옛 낱말인 공고를 낱말 표로 읽고, 읽은 표의 버전을 build마다 한 줄로 남긴다. 모르는 낱말은 위 다리표 모듈의 셈으로 넘긴다, ADR 0138) |
| build-marts, build-history-marts | `mart/win_rate_distribution.py` | `mart.win_rate_distribution_monthly` |
| build-marts | `mart/open_auction_snapshot.py` | `mart.open_auction_snapshot`, `mart.open_auction_snapshot_item`, `core.auction_attempt` |
| build-marts | `mart/visible_since.py` | `mart.open_auction_snapshot` (채우는 build 안에서 처음 보인 시각을 앞 활성 build에서, 거기 없으면 물린 build에서 이어 받는다) |
| reap-marts | `mart/reaper.py` | `mart.org_round_summary`, `mart.win_rate_distribution_monthly`, `mart.open_auction_snapshot`, `mart.learned_pick_value`, `mart.eligibility_round`, `mart.eligibility_area_period_summary`, `mart.firm_round_entry`, `mart.firm_period_summary`, `mart.build_coverage`, `mart.build_exclusion_month`, `mart.build_stale_auction`, `mart.build_vocabulary_gap`, `mart.build_item_words` (시한이 지난 superseded build의 행 회수. 원장 build 행은 쓰지 않는다, EAT-254) |
| learned-pick-values, learned-pick-model-import, value-check-model-archive | `learned_pick/store.py` | `mart.build`, `mart.learned_pick_model`, `mart.learned_pick_value`, `mart.learned_pick_value_firm` (재개할 때 그 build의 이전 행을 지운다. 학습 맞춤 build는 일반 mart 부속 표를 쓰지 않는다, ADR 0076) |
| value-check-replay | `value_check/store.py` | `mart.build`, `mart.value_model_score`, `mart.value_model_score_target`, `mart.value_model_score_round` (재개할 때 그 build의 이전 행을 지운다. 앞 활성 build의 다른 대상 줄을 옮겨 쓴다, ADR 0090. 공고마다의 재생 값은 달 성적과 같은 채움에 든다, ADR 0128) |

### 진입점에 연결되지 않은 writer

| 단계 | 모듈 | 쓰는 곳 |
|---|---|---|
| 없음 | `core/region_mapping_projection.py` | `core.code_mapping` |
| 없음 | `core/code_coordinate_projection.py` | `core.code_value_coordinate` |

두 모듈은 통합 테스트만 부르고 어떤 CLI 명령에서도 닿지 않는다(2026-09-10 조사, EAT-125). 마이그레이션
seed도 두 표에 행을 넣지 않으므로 운영 DB의 `core.code_mapping`·`core.code_value_coordinate`는 이 경로로는
채워지지 않는다. 연결할지 삭제할지는 별도 issue에서 정한다. 그때까지 검사기는 이 두 행으로 소스와
지도를 맞춘다.

## 4. 누가 읽는가

- API(`apps/server`)는 `core`·`mart`·`app`을 읽고, `ingest`에서는 아래 표만 읽는다(SELECT만). 권한은 `infra/base/db-provisioning.sql`이 소유한다.
  - `ingest.collection_source`·`ingest.run`: 관제 화면과 수집 표지(ADR 0092 결정 6).
  - `ingest.publication`·`ingest.publication_record`의 상태·시각·번호 열: 회차 요약 build 뒤에 발행한 공고 찾기, 수집 표지의 `resultsThrough`, 오늘 수집 회차가 끝난 시각([ADR 0140](../adr/0140-round-summary-reads-fresh-collections.md) 결정 8).
- mart build는 `core`와 함께 `ingest.publication`·`publication_record`·`normalized_record`(발행이 실은
  record type)와 `ingest.run`(수집 mode)을 읽고, `open_auction_snapshot`은 봉인된 release의 목록 관측을
  R2에서 다시 읽는다.
- 운영 SQL([runbook §4](../operations/collection-runbook.md))은 `ingest`를 직접 읽는다.

## 5. 생성된 ERD

- [`ingest`](generated/erd-ingest.md) · [`core`](generated/erd-core.md) · [`mart`](generated/erd-mart.md) ·
  [`app`](generated/erd-app.md)
- 원천은 `packages/db/drizzle/<최신 마이그레이션>/snapshot.json`이다. Drizzle 마이그레이션을 만든 커밋에서
  `pnpm architecture:erd:write`를 실행해 함께 커밋한다. `architecture:check`의 `db-erd`가 drift를 실패시킨다.
