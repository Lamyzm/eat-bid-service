---
id: GOV-GUIDE-AUDIT-CRAWLER
status: evidence
canonical_for: guide-audit-crawler-patterns
last_reviewed: 2026-12-10
review_trigger: crawler-guide-or-dataplane-capture-run-or-monitoring-changes
---

# 가이드 대조 C — 크롤러 패턴 장부

2026-12-10 사장님 지시로 새 프로젝트 가이드(`research_notes/새 프로젝트 구조 회고/guide/`)를 규칙 하나씩 우리 코드와 맞대 본
기록이다. issue는 [#572](https://github.com/Lamyzm/eat-bid-service/issues/572)이다. 대상은 `코드패턴-크롤러.md` C0~C13,
`템플릿-크롤링-웹서비스.md` §2-4·§2-5·§4-1(R1~R9), `patterns-crawler.md`(Python판), `crawler-egress.md`,
`reports/크롤러 운영 관제 최소 구현.md`다.

## 결론

| 상태 | 수 |
| --- | ---: |
| 적용(같은 효과를 다른 수단으로 내는 것 포함) | 68 |
| 부분 | 19 |
| 미적용 | 16 |
| 의도적으로 다름 | 14 |
| 넘김(다른 대조 경로 소유) | 2 |
| 합계(규칙 줄) | 119 |

- **가장 큰 빈칸은 run 심박(R7)이다.** `ingest.run`에 `heartbeat_at`이 없다. OOM·SIGKILL로 죽은 회차는 다음 회차나
  사람이 `close-stalled-run`으로 닫을 때까지 `running`으로 남는다. SIGTERM을 받는 처리도 없어서 시간 초과 회차도
  `finally` 없이 죽는다. 가이드가 첫날 몫으로 꼽은 R1·R3·R6·R7 중 R3(선택 칸 채움률, [#587](https://github.com/Lamyzm/eat-bid-service/issues/587))와 R7이 비어 있다. 심박 칸은 마이그레이션이 필요하고 판정은 감시 경로(#536)에 있다. 그래서 후속 issue [#586](https://github.com/Lamyzm/eat-bid-service/issues/586)으로 넘긴다.
- **정책 숫자 두 벌은 이 대조에서 고치는 중이다(PR #589, 병합 전이라 "부분"으로 센다).** 소스 시간 제한과 재시도 예산이 설정 기본값과 client 기본값에 두 벌로
  있었다. 병합되면 `eatbid/source/policy.py` 한 파일이 소유하고 AST 검사 시험이 지킨다([#579](https://github.com/Lamyzm/eat-bid-service/issues/579)).
- **Accepted ADR과 정면으로 부딪히는 규칙은 하나다.** 가이드는 "Argo mutex·semaphore로 소스 동시 실행을 막지 않는다"고
  한다. 그런데 ADR 0084 결정 2는 source semaphore를 Argo에 남긴다. 운영 기록에도 semaphore 죽은 보유로 수집이 21시간
  멈춘 사례가 있다(collection-runbook). 대체 초안은 [ADR 0110](../../adr/0110-source-call-limit-held-by-database.md)(Proposed)이다.
- 가이드는 크롤러를 TypeScript로 짜라고 권한다. 우리 dataplane은 Python이므로 언어·도구 규칙(undici·pino·vitest·
  dependency-cruiser·전역 `fetch` 금지 등)은 "의도적으로 다름"으로 두고, 설계 규칙만 대조했다. 가이드 스스로도
  "eat-bid 인용은 설계만 옮긴 것"이라고 적었다.

## 읽는 법

- 상태는 넷이다. **적용**은 같은 효과의 코드가 있다. **부분**은 일부만 있다. **미적용**은 없다.
  **의도적으로 다름**은 우리가 다른 길을 골랐고 그 이유가 있다. 다른 대조의 경로가 소유하는 두 줄(C5.9 인프라 #573,
  C10.3 관제 화면 #536)은 **넘김**으로 적고 그쪽에 전달한다. 가이드의 "하지 말 것"은 규칙 하나에 한 줄로 적었다. 예외로 C8의
  다섯 가지(자동 병합·판정 실패 시 그냥 삽입·손 가중치 점수·날짜창 전체 끌어오기·`shared/ai/`에 결정 로직)는 근접 중복 문제
  자체가 없어 C8.1 한 줄로 합쳤다. "적용(다른 꼴)"처럼 괄호를 단 적용은 같은 효과를 다른 수단으로 낸다.
- 증거의 경로는 `apps/dataplane/src/eatbid/` 기준이다. 줄 번호는 2026-12-10 origin/main(`f1ce5c90`, #552 병합 뒤)이다.
- 이름 대응: 가이드 `crawl_sources` ≈ `ingest.collection_source`(#552)·`ingest.source_hold`, `crawl_runs` ≈ `ingest.run`,
  `crawl_errors` ≈ `ingest.run.failure_category`·`ingest.request_unit`, `crawl_items` ≈ `ingest.raw_observation`과 core 사실,
  `ops_incidents` ≈ `monitoring.violation`, pg-boss 5분 평가기 ≈ `expectation-check` CronWorkflow(15분).

## 0. 뼈대

| # | 규칙(출처) | 상태 | 증거 | 할 일 |
| --- | --- | --- | --- | --- |
| 0.1 | TS 모노레포 `apps/crawler`, Node·undici·pino·vitest(코드패턴 머리 "스택 결정") | 의도적으로 다름 | `apps/dataplane`은 Python 3.13·uv·httpx·pytest(ADR 0007). 가이드도 eat-bid는 Python이라 설계만 옮겼다고 적음 | 없음. 언어를 바꿀 근거 없음 |
| 0.2 | 실행 입구는 하나(0-1 `run.ts`) | 적용 | `pyproject.toml` `[project.scripts] eatbid = "eatbid.cli:main"`, 모든 명령이 `cli/main.py`의 `main()` → `build_application` 한 경계를 지남 | 없음 |
| 0.3 | 소스 하나 = 폴더 하나(0-1) | 적용 | `source/eat/`, `source/reference/` | 없음 |
| 0.4 | 래퍼 우회 금지를 의존성 규칙으로 강제(0-2 dependency-cruiser) | 부분 | 업무 코드는 `source/client.py` port만 본다. httpx를 import하는 곳은 `source/eat/{http_client,exchange}.py`, `source/reference/mois_client.py`, 감시·k8s 어댑터, `composition.py`(조립부), 프로브 `scripts/eat_probe.py:15`뿐(grep `^import httpx`). 조립부의 직접 호출 `composition.py:1059·1088·1093`은 감시용이다. 그러나 이를 막는 import 검사기는 없다. 거래 소유권만 `tests/unit/test_transaction_ownership_static.py`가 문법 검사로 막는다 | [#588](https://github.com/Lamyzm/eat-bid-service/issues/588) |
| 0.5 | 전역 `fetch`·`console.log` 금지(0-2, C11) | 의도적으로 다름 | Python에는 해당 전역이 없다. 출력은 아래 C11 | 없음 |
| 0.6 | 정책 숫자는 한 파일에만(0-3, 멘토 4주차) | 부분 | PR #589가 열려 있고 병합 전이다. 지금: 시간 제한 10·30·10·10초가 `config.py:46-57`과 `source/eat/http_client.py:30-33`에, 재시도 5회·5초·×2·120초가 `config.py:74-85`와 `source/retry.py:52-55`에 두 벌. 병합되면: `source/policy.py` 한 파일, `tests/unit/test_source_policy_single_owner.py`가 리터럴 재등장을 막음 | #579 |
| 0.7 | 에러 종류는 상수로(0-3 `ErrorKind`) | 적용 | `failures/categories.py` `EXIT_CODE_BY_CATEGORY`. exit code와 DB `failure_category`가 한 어휘(`cli/main.py:42` 주석) | 없음 |
| 0.8 | 모델은 contracts 하나에서(0-4) | 적용 | Zod → JSON Schema → `generated/ingestion_v2.py`(ADR 0021), `pnpm contracts:python:check`가 drift를 막음 | 없음 |
| 0.9 | DDL은 drizzle만(0-5) | 적용 | `packages/db/src/schema/ingest/run.ts`. dataplane에 DDL 없음 | 없음 |

## C1. 공통 실행 래퍼

| # | 규칙 | 상태 | 증거 | 할 일 |
| --- | --- | --- | --- | --- |
| C1.1 | 모든 수집은 래퍼 안에서, run 행을 열고 닫는다 | 적용 | `ingest.run`(`packages/db/src/schema/ingest/run.ts:20`) `status`·`started_at`·`ended_at`. 닫기는 `ingest/postgres_run_closure.py` | 없음 |
| C1.2 | 같은 소스 동시 실행은 DB 자물쇠로 | 부분 | 요청 단위는 `pg_advisory_lock(request_unit_id)`(`ingest/postgres_repository.py:159`). 소스 동시성은 Argo semaphore `eatbid-source-{live,reconcile,results,backfill,limit}`(`infra/base/workflows/semaphore.yaml`)가 맡음(ADR 0084 결정 2) | ADR 0110(Proposed) |
| C1.3 | 건수·바이트·상태코드·비용 기록 | 부분 | 건수는 `ingest.run.expected_count`·`captured_count`·`published_count`·`excluded_count`, 시도 수는 `request_unit.attempt_count`. 응답 바이트·상태코드 분포는 run 단위 합계가 없음. 프록시가 없어 비용은 해당 없음 | 관제 화면이 필요로 할 때 |
| C1.4 | 예외는 기록하고 원인을 남긴다 | 적용 | `render_failure`(정의 `failures/report.py:49`, 호출 `cli/main.py:416-417`, 비밀 지운 메시지), run의 `failure_category` | 없음 |
| C1.5 | 차단·CAPTCHA면 소스를 멈추고 알린다(`CrawlStop`) | 적용 | 403·429 → `SOURCE_THROTTLED`(`pipeline/capture.py:81·105-106`) → `ingest.source_hold` 지수 보류(`pipeline/source_hold.py`, ADR 0055) → 감시 `source-hold` 기대 | 없음 |
| C1.6 | run 심박 `heartbeat_at`(보강 ⑥) | 미적용 | `ingest.run`에 칸 없음(`run.ts:20-41`). `heartbeat` grep은 바깥 심박(`monitoring/heartbeat.py`)뿐 | [#586](https://github.com/Lamyzm/eat-bid-service/issues/586) |
| C1.7 | 기록 연결과 업무 연결을 나눠 업무 되감기에 기록이 안 사라지게 | 적용(다른 수단) | 연결 하나에 명시적 거래 소유(`transaction_scope.py`, ADR 0059). 실패 기록은 업무 거래 밖에서 commit | 없음 |
| C1.8 | SIGTERM을 예외로 바꿔 `finally`가 돌게(협조 취소) | 미적용 | `signal`·`SIGTERM` grep 0건. Argo `activeDeadlineSeconds`가 보내는 SIGTERM에 프로세스가 곧바로 죽고 run이 `running`으로 남음 | [#586](https://github.com/Lamyzm/eat-bid-service/issues/586) |
| C1.9 | Argo mutex·semaphore로 소스 상호 배제를 하지 않는다 | 부분 | mutex는 DB advisory lock으로 옮기는 중(ADR 0084 3단계, PR #395). semaphore는 남음. 죽은 보유 사고: `docs/operations/collection-runbook.md:379`(21시간 대기)·`:422-424`(재부팅 교착, §4.4) | ADR 0110 |
| C1.10 | PgBouncer transaction pooling으로 advisory lock을 쥐지 않는다 | 적용 | `infra`에 pooler 없음(grep `pgbouncer\|pooler` 0건). psycopg 직결 | 없음 |
| C1.11 | 감시·API가 `running`을 `abandoned`로 바꾸지 않는다 | 적용 | 닫기는 운영자 명령 `close-stalled-run`(`composition.py:720`, `workflow-template.yaml:1710-1712` "어떤 DAG도 이 template을 task로 갖지 않는다"). 감시 모듈(`monitoring/`)은 `ingest.run`을 읽기만 한다(`expectations.py:131·181`의 `from ingest.run`) | 없음 |
| C1.12 | 건별 실패로 run 전체를 죽이지 않는다 | 적용(다른 꼴) | 수집은 요청 단위(`request_unit`)로 재개되고 실패 단위가 기록됨. 다만 발행은 `observed = expected`일 때만이라 한 건 실패가 발행을 막는 것은 의도(정언명령·ADR 0061) | 없음 |
| C1.13 | 래퍼 밖에서 DB에 쓰는 일회성 스크립트 금지 | 적용 | `apps/dataplane/scripts/`: 프로브는 `httpx.Client`를 직접 만들어 읽기만 한다(`eat_probe.py:126`, 재시도·크기 제한 래퍼 밖. 머리 "R2와 PostgreSQL을 건드리지 않는다"), 나머지는 생성·가명화·보고서. 백필은 `backfill-pipeline` 템플릿 | 없음 |
| C1.14 | 큐(pg-boss)가 멈춘 잡을 알아서 처리한다고 가정하지 않는다 | 부분 | 큐가 없고 Argo 회차가 run을 연다. 멈춘 run은 사람이 `close-stalled-run`으로 닫는다(C1.11). 자동으로 알아채는 심박은 없다(R7) | [#586](https://github.com/Lamyzm/eat-bid-service/issues/586) |

## C2. fetch / parse / store

| # | 규칙 | 상태 | 증거 | 할 일 |
| --- | --- | --- | --- | --- |
| C2.1 | 단계 분리 fetch → raw 저장 → parse → upsert | 적용 | `pipeline/` discover → capture → normalize → validate → project. `pipeline/capture.py:66-75` `store.put`이 `record_observation`보다 먼저 | 없음 |
| C2.2 | parse는 순수, 네트워크 없음 | 적용 | normalize는 보존한 raw bytes만 읽음(`source/eat/normalize.py`), replay가 네트워크 없이 돎 | 없음 |
| C2.3 | 선택 칸 채움 수를 run 단위로 센다(보강) | 미적용 | run에 칸별 채움 수 없음 | [#587](https://github.com/Lamyzm/eat-bid-service/issues/587) |
| C2.4 | 증분 수집: 목록 기준·연속 seen 멈춤·조건부 요청 | 부분 | 마감 뒤 재조회 창(`pipeline/refetch_policy.py:33-40`)과 재조회 기준(`refetch_baseline.py`)이 "같은 공고를 매번 받지 않기"를 맡음. ETag·If-Modified-Since는 없음(eaT 응답에 검증값을 쓰지 않음) | 없음(필요 측정 없음) |
| C2.5 | 한 run 전체를 거래 하나로 묶지 않는다 | 적용 | 공고 회차 묶음 커밋(ADR 0084 결정 1, `PUBLICATION_PROJECTION_BATCH_SIZE`) | 없음 |
| C2.6 | store를 병렬로 돌리지 않는다 | 적용 | 동기 Python, 단일 연결 | 없음 |
| C2.7 | 소스마다 `BaseScraper` 상속 금지 | 적용 | 단계가 함수·값 객체로 나뉨. 상속 계층 없음 | 없음 |

## C3. Egress(출구)

| # | 규칙 | 상태 | 증거 | 할 일 |
| --- | --- | --- | --- | --- |
| C3.1 | 출구 tier·승인(T1~T3, 사유·만료·예산) | 의도적으로 다름 | 소스는 공공 eaT 하나, 출구는 클러스터 직결 하나. 프록시·고정 IP 승격이 없음 | 프록시를 들일 때 다시 |
| C3.2 | 리다이렉트를 따라가지 않는다 | 부분 | eaT는 따르지 않는다(`source/eat/http_client.py` `follow_redirects=False`, 프로브 `eat_probe.py:126`). 행정안전부 기준정보 다운로드는 따른다(`source/reference/mois_client.py:103`, 이유 주석 `:101` "CDN 경로로 옮기는 변화는 전송 경로 변경") | 없음(eaT 아닌 정부 파일 받기의 의도된 예외. 바꾸면 기준정보 갱신이 끊길 수 있음) |
| C3.3 | env 프록시를 무시한다(`trust_env=False`) | 미적용 | `trust_env` grep 0건 → httpx 기본값 True. 지금 파드 env에 `HTTP(S)_PROXY`가 없어 영향은 없음 | [#588](https://github.com/Lamyzm/eat-bid-service/issues/588) |
| C3.4 | 식별 가능한 봇 UA, 브라우저 위장 금지 | 의도적으로 다름 | `http_client.py` `USER_AGENT_HEADER`가 Chrome UA, `X-Requested-With: XMLHttpRequest`. 가이드도 "상대가 공공 조달 시스템이라 문제가 되지 않았을 뿐"이라 적음. Nexacro 엔드포인트가 브라우저 헤더를 기대하고, 바꾸면 차단 위험이 있음 | 없음. 지금 상태 유지(추천안 채택, 사장님 2026-12-11). 바꾸려면 먼저 dev에서 시험 |
| C3.5 | TLS 검증을 끄지 않는다 | 적용 | `http_client.py` "verify 인자를 노출하거나 덮어쓰지 않아 CA 검증 기본값을 유지" | 없음 |
| C3.6 | 키·출구 로테이션 금지, 소비자 VPN·KYC 없는 프록시 금지 | 적용 | 로테이션·프록시 코드 없음 | 없음 |

## C4. 속도 제한·429/403·차단기·robots

| # | 규칙 | 상태 | 증거 | 할 일 |
| --- | --- | --- | --- | --- |
| C4.1 | 재시도는 "다시 보내면 달라질 수 있는가"로 가른다 | 적용 | `source/retry.py` 머리 주석, 5xx·전송 오류만 재시도 | 없음 |
| C4.2 | 403·451·챌린지는 재시도·출구 변경 없이 멈춘다 | 적용 | 403·429는 재시도 없이 보류(`pipeline/capture.py:81·105-106`, `pipeline/source_hold.py`) | 없음 |
| C4.3 | 회로 차단기(최근 50건 중 20%) | 적용(더 엄격) | 한 번의 403·429로 정시 실행 전체를 15분→24시간 지수 보류(ADR 0055). 비율 창 대신 첫 신호에 멈춤 | 없음 |
| C4.4 | 등록 도메인 단위 RPS 제한 | 부분 | 요청 간 최소 간격 없음. 동시성은 Argo semaphore 자리 수(live 1·results 1·reconcile 2·backfill 8)와 쪽 예산 `SOURCE_PAGE_BUDGET`이 묶음 | ADR 0110 결정과 함께 |
| C4.5 | robots.txt를 우리 출구·UA로 직접 받아 지킨다 | 부분 | 코드 검사 없음(grep 0건). 2026-12-10 `https://ns.eat.co.kr/robots.txt` 수동 확인: `User-agent: *` 그룹은 `Allow: /$`뿐이고 Disallow 없음 → 수집 경로 허용. 따로 있는 `Googlebot` 그룹의 `Disallow: /openapi/search/search.do`는 우리 UA에 해당하지 않고 우리가 부르지 않는 경로. `docs/operations/eat-source-terms.md:15,69`는 아직 "robots 대조 기록이 없다"고 적음 | [#588](https://github.com/Lamyzm/eat-bid-service/issues/588)(정기 확인과 그 문서 갱신) |
| C4.6 | 차단 응답 본문을 증거로 보존 | 적용 | capture가 status와 무관하게 raw를 먼저 저장(`capture.py:73` `store.put` 뒤 `:77` 관측 기록) | 없음 |
| C4.7 | 재시도 대기 합에 상한 | 적용 | `TransientRetryPolicy.backoff_delays()` `max_total_backoff` | 없음 |
| C4.8 | 대기 중 SIGTERM에 바로 깨어난다 | 미적용 | `time.sleep`(`retry.py` `sleep_between_attempts`), 신호 처리 없음(C1.8) | [#586](https://github.com/Lamyzm/eat-bid-service/issues/586) |
| C4.9 | 같은 도메인을 두 소스가 긁으면 도메인 단위 자물쇠 | 의도적으로 다름 | 수집 소스가 eaT 하나 | 없음 |
| C4.10 | CAPTCHA를 풀거나 풀이 서비스를 붙이지 않는다 | 적용 | `captcha` grep 0건. 차단 신호는 보류로 멈춘다(C4.2) | 없음 |
| C4.11 | `robots_policy='ignore'` 같은 끄는 선택지를 만들지 않는다 | 적용 | robots 설정 자체가 없다. 지키는 검사가 없는 것은 C4.5 | 없음 |
| C4.12 | "200이 아니면 출구를 버린다" 판정을 들이지 않는다 | 적용 | 출구 교체 코드가 없다. 403·429는 보류, 5xx·전송 오류만 재시도(C4.1) | 없음 |

## C5. raw 저장

| # | 규칙 | 상태 | 증거 | 할 일 |
| --- | --- | --- | --- | --- |
| C5.1 | 내용 주소 키, 덮어쓰기 금지 | 적용 | `storage/object_store.py:63` `raw/{source}/{endpoint}/{sha256}.{media}.gz`, `storage/r2_store.py` `IfNoneMatch` | 없음 |
| C5.2 | 412(진 쪽)는 head로 해시만 확인 | 적용 | `r2_store.py:179` `_head_authoritative_object` | 없음 |
| C5.3 | 해시는 압축 전 본문, gzip은 결정적 | 적용 | `object_store.py:52` `raw_content_sha256(body)`, `:73` `deterministic_gzip(mtime=0)` | 없음 |
| C5.4 | 키에 UTC 날짜(수명 규칙과 맞물림) | 의도적으로 다름 | 우리 raw는 영구 보관(정언명령 1 "R2의 불변 raw 객체"). 수명 삭제가 없어 날짜가 필요 없음. 가이드도 이 차이를 적음 | 없음 |
| C5.5 | 키에 URL 해시 | 의도적으로 다름 | 요청 정체성은 DB `request_unit.request_params_hash`가 소유. 같은 바이트는 같은 객체를 공유해도 관측 행이 따로 남음 | 없음 |
| C5.6 | `ContentEncoding: gzip`을 붙이지 않는다 | 의도적으로 다름 | `r2_store.py:168`이 붙임. 읽기는 boto3뿐이라 문제 없음(가이드도 같은 판단). 관제 화면이 서명 URL로 브라우저에서 열 계획이 생기면 재검토 | 관제 화면이 raw를 열 때 |
| C5.7 | raw 저장 실패면 파싱·적재 안 함 | 적용 | `capture.py`에서 `store.put` 예외가 위로 올라감 | 없음 |
| C5.8 | provider 예외 세부를 로그에 흘리지 않는다 | 적용 | `r2_store.py:51` `R2ProviderError`, `from None` | 없음 |
| C5.9 | 크롤러 R2 토큰은 쓰기 전용, 수명 규칙 | 넘김 | 토큰 권한·버킷 정책은 인프라 대조(D, #573) 몫 | #573 |
| C5.10 | 비ASCII URL을 객체 메타데이터에 넣지 않는다 | 적용 | `r2_store.py:171` Metadata는 sha256과 길이뿐 | 없음 |

## C6. 파서

| # | 규칙 | 상태 | 증거 | 할 일 |
| --- | --- | --- | --- | --- |
| C6.1 | strict 스키마로 "칸이 비었다"를 실패로 드러낸다 | 적용 | 검토된 schema 계약 지문(`source/eat/schema_contract.py`), 미확인 코드·불완전 응답은 격리(`DATA_QUARANTINED`) | 없음 |
| C6.2 | parser version을 남긴다 | 적용 | `ingest.run.parser_version`, core lineage의 parser version | 없음 |
| C6.3 | 실패에 raw 키를 남겨 바로 열 수 있게 | 적용 | 관측 행이 raw 객체 키를 가짐. 격리된 run은 replay 대상(`ingest/postgres_replay_repository.py:228`) | 없음 |
| C6.4 | 필수 칸 결측은 실패(R4), 선택 칸 결측은 채움률(R3) | 부분 | 필수 칸은 계약 검증이 막음. 선택 칸 채움률 기록 없음 | [#587](https://github.com/Lamyzm/eat-bid-service/issues/587) |
| C6.5 | 파서 안에서 LLM으로 칸을 채우지 않는다 | 적용 | normalize에 외부 호출 없음 | 없음 |
| C6.6 | contracts 스키마를 소스 폴더에서 고쳐 쓰지 않는다 | 적용 | 생성 모델을 그대로 import(`generated/ingestion_v2.py`) | 없음 |
| C6.7 | 출력이 바뀌었는데 parser version을 그대로 두지 않는다 | 부분 | 입력 쪽 검토된 schema 지문은 parser version에 묶인다(`source/eat/bid_list.py:53`, `normalize.py:37`). 정규화 출력이 바뀐 것을 보고 버전 올림을 요구하는 검사는 없다 | C9.3과 함께 |

## C7. upsert·멱등

| # | 규칙 | 상태 | 증거 | 할 일 |
| --- | --- | --- | --- | --- |
| C7.1 | 같은 run을 두 번 돌려도 결과가 같다 | 적용 | `reserve_capture`가 이미 받은 관측을 돌려줌(`capture.py:62`, resume), 투영은 `on conflict`·관측 번호 순(ADR 0065·0070) | 없음 |
| C7.2 | content hash는 사실 칸으로만 | 적용(다른 꼴) | `core/models.py:89` `canonical_projection_fingerprint` | 없음 |
| C7.3 | 무조건 덮어쓰지 않는다(바뀐 것만 갱신) | 적용 | 개정본은 새 관측으로 쌓이고 최신은 관측 번호 순(ADR 0065) | 없음 |
| C7.4 | 목록에서 사라졌다고 지우지 않는다 | 적용 | 관측은 append-only, 공고 회차는 삭제하지 않음 | 없음 |
| C7.5 | URL 정규화를 한 번 정하면 바꾸지 않는다 | 의도적으로 다름 | 정체성은 URL이 아니라 원천 코드(정언명령 2: `(source_system, code_scheme, code)`) | 없음 |
| C7.6 | 해시는 키 순서를 고정해 만든다(`JSON.stringify` 금지) | 적용 | `core/models.py:92` 구성원을 `sorted`로 정렬한 뒤 지문 | 없음 |

## C8. 근접 중복

| # | 규칙 | 상태 | 증거 | 할 일 |
| --- | --- | --- | --- | --- |
| C8.1 | pg_trgm·MinHash 후보 → 사람 결정, 자동 병합은 정확 중복만 | 의도적으로 다름 | eaT 공고는 원천 공고번호·차수로 정체성이 정해지고 재공고는 원본 관계로 잇는다(정언명령 2·4). 여러 출처의 같은 행사를 묶는 문제가 없음 | 두 번째 출처가 생길 때 |

## C9. Golden test

| # | 규칙 | 상태 | 증거 | 할 일 |
| --- | --- | --- | --- | --- |
| C9.1 | fixture는 실제 raw를 결정적으로 가명화 | 적용 | `scripts/pseudonymize_eat_detail_fixture.py`, `tests/fixtures/eat/*.xml`, `tests/unit/test_pseudonymize_eat_detail_fixture.py` | 없음 |
| C9.2 | 가명화가 파서 신호를 지우지 않는다 | 적용 | 재입찰 접미사 보존(가이드가 우리 `resolve_bid_name`을 출처로 인용) | 없음 |
| C9.3 | 출력 스냅숏에 parser version을 함께 둔다 | 부분 | 파서 시험은 단언 기반(`tests/unit/test_eat_normalize*.py`). 스냅숏 파일·버전 줄 없음 | 없음(단언이 같은 회귀를 잡음. 스냅숏 도입은 측정된 놓침이 생길 때) |
| C9.4 | DB 시험은 실제 마이그레이션으로 | 적용 | `tests/integration/conftest.py` | 없음 |
| C9.5 | 운영 golden URL 프로브(R8) | 미적용 | 정시 수집 끝의 고정 상세 재파싱 없음 | R8과 함께 |
| C9.6 | 스냅숏을 `-u`로 습관처럼 갱신하지 않는다 | 의도적으로 다름 | 스냅숏 파일이 없다(C9.3) | 없음 |
| C9.7 | 시험 DB를 손 `CREATE TABLE`·`drizzle-kit push`로 만들지 않는다 | 적용 | 시험 DB도 커밋된 마이그레이션(C9.4, 정언명령 10) | 없음 |
| C9.8 | 손으로 만든 mock 응답 fixture를 쓰지 않는다 | 부분 | 상세 fixture 셋(명단·예비가격·재입찰)은 가명화 스크립트로 들였다(`2c3e56b3`). `bid-list-one.xml`·`code-list.xml`·`bid-detail-one.xml`은 출처 기록이 없다 | 없음(다음에 고칠 때 실제 raw로 바꿈) |

## C10. 재파싱

| # | 규칙 | 상태 | 증거 | 할 일 |
| --- | --- | --- | --- | --- |
| C10.1 | 다시 긁지 않고 raw에서 | 적용 | `pipeline/replay.py`, `replay-advance` CronWorkflow, `replay-pipeline` 템플릿 | 없음 |
| C10.2 | 재파싱도 같은 run 기록·같은 자물쇠 | 적용 | replay도 `ingest.run`(mode replay)을 연다 | 없음 |
| C10.3 | 화면 버튼은 큐 → Argo 제출, API가 직접 import하지 않음 | 넘김 | 관제 화면(#536·#576)이 재처리 버튼을 만들 때의 규칙 | #536에 전달 |
| C10.4 | 재파싱 결과를 한 거래로 묶지 않는다 | 적용 | 묶음 커밋(ADR 0084 결정 1) | 없음 |
| C10.5 | 파서가 바뀌지 않았으면 다시 파싱하지 않는다(`onlyOutdated`) | 적용(다른 꼴) | `pipeline/replay_target.py` 실패 창은 만든 이미지(`build_sha`)와 지금 이미지가 다를 때만 다시 고른다(EAT-274) | 없음 |

## C11. 로그·trace

| # | 규칙 | 상태 | 증거 | 할 일 |
| --- | --- | --- | --- | --- |
| C11.1 | 로그는 JSON 한 줄 | 부분 | CLI 결과와 실패는 JSON 한 줄(`cli/main.py:135`, `cache_revalidation.py:60`). 진행 줄 일부는 사람용 문장 `print`(`composition.py:167`, `learned_pick/train_job.py:141`). logging 모듈·공통 로거 없음 | 없음(OTel 결정과 함께, ADR 0046) |
| C11.2 | trace id를 이어받아 run에 남긴다 | 부분 | `trace_id`·`traceparent` grep 0건. 대신 `ingest.run.workflow_name`이 Argo 회차와 잇는다 | OTel 도입 결정(ADR 0046)과 함께 |
| C11.3 | 비밀·프록시 URL을 로그에서 가린다 | 적용 | `SecretStr`(`config.py`), `render_failure`가 비밀을 지운 메시지만 남김(`failures/report.py:49`) | 없음 |
| C11.4 | 로그를 파일·DB·메신저에 따로 쓰지 않는다 | 적용 | 표준 출력만 쓴다. 결과 JSON은 stdout, 진행·실패 줄은 stderr(`cli/main.py:418`, `cache_revalidation.py:60`, `learned_pick/train_job.py:141`). 운영 기록의 정본은 `ingest.run`·감시 원장 | 없음 |
| C11.5 | 로그 문장에 URL을 끼워 넣지 않는다 | 적용 | 소스 URL을 넣는 f-string 출력이 없다(grep `{url`) | 없음 |
| C11.6 | pino transport를 쓰지 않는다 | 의도적으로 다름 | Python, pino 없음 | 없음 |

## C12. Argo

| # | 규칙 | 상태 | 증거 | 할 일 |
| --- | --- | --- | --- | --- |
| C12.1 | 템플릿 하나 + 파라미터, 예약은 CronWorkflow | 적용 | `infra/base/workflows/workflow-template.yaml`, 모드별 CronWorkflow(정언명령 9) | 없음 |
| C12.2 | 템플릿에 `retryStrategy`를 두지 않는다 | 적용 | `infra/base/workflows`에 `retryStrategy` 0건. 재시도 예산은 프로세스 값 객체(`source/retry.py`) | 없음 |
| C12.3 | mutex·semaphore로 상호 배제하지 않는다 | 부분 | C1.9와 같음 | ADR 0110 |
| C12.4 | 멈춤(차단)을 성공(0)으로 숨기지 않는 종료 코드 | 적용(다른 값) | sysexits 64·65·69·75·76(`failures/categories.py` `EXIT_CODE_BY_CATEGORY`). 가이드의 0·3·1과 값은 다르지만 "차단은 0이 아니다"는 같음 | 없음 |
| C12.5 | `ttlStrategy` 세 값(`Error` 잔해) | 적용 | `workflow-template.yaml:34-37`, ADR 0084 결정 5 | 없음 |
| C12.6 | `kubectl patch`로 CronWorkflow를 멈추지 않는다 | 적용 | ADR 0084 결정 5 "예약 멈춤은 git으로만" | 없음 |
| C12.7 | SIGTERM 유예 안에 협조 취소를 끝낸다 | 미적용 | C1.8 | [#586](https://github.com/Lamyzm/eat-bid-service/issues/586) |
| C12.8 | 소스 일시정지의 정본은 DB | 적용 | `ingest.source_hold`. Argo `suspend`는 예약 자체를 없앨 때만 git으로 | 없음 |
| C12.9 | entrypoint를 빠뜨린 제출이 조용히 돌지 않는다 | 적용 | `workflow-template.yaml:10` `entrypoint-required`(exit 64) | 없음 |
| C12.10 | 이미지에 빌드물·운영 의존성만 | 의도적으로 다름 | Python uv 이미지(`apps/dataplane/Dockerfile`). TS `pnpm deploy` 규칙은 해당 없음 | 없음 |
| C12.11 | 브라우저 소스를 HTTP 템플릿(1Gi)으로 돌리지 않는다 | 의도적으로 다름 | 브라우저 소스가 없다 | 브라우저 소스가 생길 때 |

## C13·§4-1. 품질 평가기와 규칙 R1~R9

| # | 규칙 | 상태 | 증거 | 할 일 |
| --- | --- | --- | --- | --- |
| C13.1 | 평가기는 감시 대상 밖에서 주기적으로 | 적용 | `expectation-check` CronWorkflow(15분, 따로 뜨는 파드), `monitoring/expectations.py` | 없음 |
| C13.2 | 사건을 열고 닫고, 전환 때만 알린다 | 적용 | `monitoring.violation`·`notification`(#536 관제 정리, PR #542·#544) | 없음 |
| C13.3 | 외부 심박이 "감시자가 죽은 경우"를 맡는다 | 적용 | `config.py` `HEARTBEAT_URL`, `monitoring/heartbeat.py`(Better Stack) | 없음 |
| C13.4 | 기대값은 표 하나가 소유(규칙 복사 금지) | 적용 | `ingest.collection_source`(ADR 0092, PR #552 병합). 감시가 그 표를 읽는다(`expectations.py:204-254`) | 없음 |
| C13.5 | R1(0건)을 R3(채움률)보다 먼저 판정 | 미적용 | R3가 없다 | [#587](https://github.com/Lamyzm/eat-bid-service/issues/587) |
| C13.6 | 통계 규칙은 z와 상대 변화를 함께 본다 | 미적용 | 통계 규칙이 없다(R2) | R2와 함께 |
| C13.7 | 학습 구간에 탐지 구간을 넣지 않는다 | 미적용 | 같음 | R2와 함께 |
| C13.8 | 알림 등급 셋(즉시·하루 요약·화면만) | 부분 | 둘뿐이다. critical은 즉시 알리고 1시간마다 다시 울린다, normal은 하루 두 번 보고에 실린다(`monitoring/explanation.py:41-52`). 화면에만 두는 등급은 없다 | [#536](https://github.com/Lamyzm/eat-bid-service/issues/536) |
| R1 | 성공인데 0건 | 적용 | PR #550 `zero-yield-run:<mode>`(`expectations.py` key `zero-yield-run`) | 없음 |
| R2 | 건수 급감(median·MAD) | 미적용 | 통계 규칙. 가이드도 첫날 몫이 아니라 함 | 첫 달 오경보 측정 뒤 |
| R3 | 선택 칸 채움률 | 미적용 | run에 칸별 채움 수가 없음(C2.3) | [#587](https://github.com/Lamyzm/eat-bid-service/issues/587) |
| R4 | 파싱 실패율 | 부분 | 격리는 run 실패(`DATA_QUARANTINED`)로 드러나지만 비율 규칙은 없음 | 없음(발행이 `observed = expected`라 한 건 실패도 이미 보임) |
| R5 | 페이지당 건수 | 미적용 | 통계 규칙 | R2와 함께 |
| R6 | 신선도(마지막 생산적 run) | 적용 | `productive-freshness:<mode>`(`expectations.py`의 같은 이름 기대, ADR 0092). `poll-open`은 상세 0건이어도 목록이 달라졌으면 생산적으로 센다(ADR 0136). 회차 자체의 신선도는 `capture-freshness`(`:160`) | 없음 |
| R7 | run 정체(`heartbeat_at`) | 미적용 | 칸 없음(C1.6). `stale-validated-publication`·`backfill-progress`가 뒤늦게 잡음 | [#586](https://github.com/Lamyzm/eat-bid-service/issues/586) |
| R8 | golden URL | 미적용 | C9.5 | R1·R6 한 달 뒤 |
| R9 | 범주 사라짐 | 미적용 | 통계 규칙 | R2와 함께 |

## 후속

- [#579](https://github.com/Lamyzm/eat-bid-service/issues/579): 소스 정책 숫자 한 파일(이 대조에서 구현, 병합 대기 [PR #589](https://github.com/Lamyzm/eat-bid-service/pull/589)).
- [#586](https://github.com/Lamyzm/eat-bid-service/issues/586): R7 run 심박과 SIGTERM 협조 종료(C1.6·C1.8·C4.8·C12.7). 마이그레이션과 감시 경로(#536)가 닿는다.
- [#587](https://github.com/Lamyzm/eat-bid-service/issues/587): R3 선택 칸 채움률(C2.3·C6.4). 볼 칸은 운영 실측으로 고른다.
- [#588](https://github.com/Lamyzm/eat-bid-service/issues/588): 작은 후보 셋(`trust_env=False`, 직접 I/O import 금지 시험, robots.txt 정기 확인).
- [ADR 0110](../../adr/0110-source-call-limit-held-by-database.md)(Proposed): source semaphore를 DB가 쥐는 자리로 옮길지. 추천안 채택(사장님 2026-12-11): 후보 A 유지, ADR은 Proposed 그대로.
- eaT 요청의 Chrome UA 위장(C3.4)은 지금 상태를 유지한다("의도적으로 다름", 추천안 채택 사장님 2026-12-11). 바꾸려면 차단 위험이 있어 dev에서 먼저 본다.
- R2·R5·R9(통계 규칙)·R8(golden URL)은 가이드도 첫날 몫이 아니라 한다. R1·R6이 한 달 돈 뒤 오경보율을 보고 정한다. 첫날 몫 중 R3·R7은 위 #587·#586이다.
