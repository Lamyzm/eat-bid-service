---
id: ADR-INDEX
status: active
canonical_for: architecture-decision-record-index
last_reviewed: 2026-10-07
review_trigger: adr-status-vocabulary-or-supersession-rule-change
---

# Architecture Decision Records

ADR은 이미 내린 결정과 그 대가를 보존한다. 목표 구조를 바꾸려면 기존 파일을 소급 수정하지
말고 새 ADR을 작성해 `Supersedes` 관계를 명시한다.

상태는 `Proposed`, `Accepted`, `Deprecated`, `Superseded` 중 하나다.

| ADR | 상태 | 결정 |
|---|---|---|
| [0001](0001-greenfield-reset.md) | Accepted | 그린필드 재설계와 선택적 자산 보존 |
| [0002](0002-product-north-star.md) | Accepted | 분석 엔진 + 다사업자 운영 워크스페이스 (경계 조항 중 예측가 항목은 [0027](0027-predicted-win-probability-in-scope.md), 추천가 항목은 [0062](0062-recommended-bid-in-scope.md)가 뒤집음) |
| [0003](0003-single-monorepo.md) | Accepted | `eat-bid-service` 단일 모노레포 |
| [0004](0004-data-authority-chain.md) | Accepted | R2 raw → PostgreSQL core/app → mart 권위 사슬 |
| [0005](0005-postgresql-canonical-store.md) | Accepted | PostgreSQL canonical, canonical Parquet 보류 |
| [0006](0006-identifiers-and-code-schemes.md) | Accepted | 내부 ID와 source-scoped code scheme |
| [0007](0007-argo-runtime-boundary.md) | Accepted | Argo CD 배포, Argo Workflows 실행, 단일 scheduler |
| [0008](0008-modular-monolith.md) | Accepted | web/server/dataplane 3 deployable과 모듈러 모놀리스 (배포 단위 셋은 [0078](0078-browser-extension-as-fourth-deployable.md)이 넷으로 대체) |
| [0009](0009-drizzle-owns-ddl.md) | Accepted | Drizzle migration이 유일한 DDL 경로 |
| [0010](0010-append-only-observations-and-revisions.md) | Accepted | append-only 관측/revision과 원자적 발행 |
| [0011](0011-versioned-derived-analytics.md) | Accepted | 분석은 버전된 재생성 가능 파생물 |
| [0012](0012-security-observability-and-recovery-baseline.md) | Accepted | 초기 보안·관측·복구 기준 |
| [0013](0013-drizzle-v1-release-lane.md) | Accepted | Drizzle v1 RC 단일 release lane |
| [0014](0014-normalization-attempt-lineage.md) | Accepted | immutable raw evidence → run-scoped normalization attempt → frozen publication member |
| [0015](0015-canonical-projection-lineage.md) | Accepted | normalized interpretation → canonical revision 직접 lineage와 원자 projection |
| [0016](0016-nest-effect-application-boundary.md) | Accepted | Nest lifecycle·Effect 실행·Drizzle repository·HTTP 횡단 관심사 경계 |
| [0017](0017-greenfield-server-composition-reset.md) | Accepted | 탐색용 server route를 새 composition에 싣지 않고 inventory+Git 이력으로 보존 |
| [0018](0018-application-identity-and-id-wire-format.md) | Accepted | provider subject→bigint principal 경계와 무손실 bigint HTTP 인코딩 |
| [0019](0019-nest12-runtime-without-cli.md) | Accepted | Nest 12 runtime은 채택하되 불가능한 CLI/TypeScript peer lane은 분리 |
| [0020](0020-semantic-values-temporal-zod-contracts.md) | Superseded | 의미 있는 값 타입, Temporal 시간 모델, Zod wire 계약 |
| [0021](0021-zod-portable-contract-hub.md) | Accepted | Zod portable contract hub와 Python 생성 계약 |
| [0022](0022-infisical-secret-value-authority.md) | Accepted | Infisical 비밀값 SSOT와 로컬·CI·Kubernetes 전달 경계 |
| [0023](0023-nextjs-web-modular-boundaries.md) | Accepted | Next.js Web 모듈 경계와 계약 소비 (legacy 공존의 baseline 운영은 [0042](0042-legacy-ledger-retirement-and-changed-scope-checks.md)가 대체) |
| [0024](0024-free-github-tag-gated-publication.md) | Accepted | 무료 GitHub tag 기반 publication gate |
| [0025](0025-source-release-manifest.md) | Accepted | source release manifest와 봉인된 raw membership |
| [0026](0026-provider-neutral-ai-review-and-canonical-skills.md) | Accepted | provider 중립 AI advisory 리뷰, Claude 구독 폴백, canonical Agent Skill 위치 |
| [0027](0027-predicted-win-probability-in-scope.md) | Accepted | 예측 승률을 판단 재료로 경계 안에 (자동 투찰은 밖에 유지, 추천가 배제는 [0062](0062-recommended-bid-in-scope.md)가 대체) |
| [0028](0028-cache-components-and-self-hosted-cache.md) | Accepted | Cache Components 조건부 활성화, Suspense 격리, replica 1 in-memory cache와 `use cache` 소유 경계 |
| [0029](0029-eat-v2-bid-list-contract.md) | Accepted | `eat-v2` 상세 계약에 `ds_bidList` 블록 (`eat-v1` 은 유지) |
| [0030](0030-competitor-count-is-the-primary-material.md) | Accepted | 화면의 주인공을 경쟁자 수와 승률 곡선으로 (학교별 추이는 내리지 않고 자리만 뒤로) |
| [0031](0031-decision-screen-frontend-rendering.md) | Accepted | 결정 화면의 상태 소유(nuqs)·직접 그린 차트·headless 표·측정 후 가상화 |
| [0032](0032-authentication-and-authorization-boundary.md) | Accepted | 인증·인가 경계: Nest가 Better Auth(Google)를 마운트, principal bigint, 역할 owner\|member, 명시적 계정 초기화, 등록된 사업자는 워크스페이스 안에서만 유일하고 core 연결은 조회가 파생 |
| [0033](0033-bid-submission-partitioning-and-supplier-core.md) | Accepted | 투찰·낙찰·업체 core 테이블 다섯, `core.bid_submission`의 개찰 연도 range 파티션, `auction.v2` 발행 개방 (§1의 계정→party 영구 링크 전제는 [0049](0049-supplier-identity-is-observed-per-submission.md)가, 업체명을 `code_label_observation`에 두는 문장은 [0063](0063-supplier-label-lives-on-the-submission.md)가 대체) |
| [0034](0034-mart-build-identity-and-atomic-activation.md) | Accepted | `mart.build` 빌드 원장, partial unique index 활성 포인터와 상태 trigger, mart 단위 전량 재빌드, build 속성으로서의 지역 코드 체계 |
| [0035](0035-administrative-region-canonical-and-mapping.md) | Accepted | 행정안전부 법정동코드 canonical, 시도·시군구 grain, release별 계층, 별도 표의 좌표, 증거 기반 eaT 매핑 (재선언 ledger는 [0042](0042-legacy-ledger-retirement-and-changed-scope-checks.md)로 철거) |
| [0036](0036-read-cache-tags-and-invalidation-owner.md) | Accepted | 결정 화면 읽기 캐시의 안정 태그 어휘, dataplane이 부르는 web `/internal/cache/revalidate`, 유계 `cacheLife` (0031 7항 대체) |
| [0037](0037-poll-open-detail-refetch-policy.md) | Accepted | poll-open 상세 재호출을 목록 신호 넷(`BID_CNT`·상태·마감·변경시각)의 변화와 마감 전이로 좁히고, 기준은 마지막 봉인 release, 강제 전량 재호출은 daily-reconcile |
| [0038](0038-additive-ingestion-fields-and-parser-version.md) | Accepted | 봉인된 수집 계약의 optional 가산 확장(`exclude_unset` canonical 재직렬화), `location.eligibilityAreas`, 라벨을 싣는 파서는 새 version `eat-v3` (0014·0025·0029 refine) |
| [0040](0040-observed-rates-in-organization-history.md) | Accepted | 기관 이력의 낙찰·차순위 사정률은 ObservedBidRate로 보존하며 하한율의 100 상한은 유지(0033 §2 일부 대체) |
| [0041](0041-attempt-roster-read-and-observed-amount.md) | Accepted | 회차 명단의 동일 revision 조회와 EFT_ALL_AMT 관측 제출금액 표시, 계산용 원천 금액 분리 |
| [0042](0042-legacy-ledger-retirement-and-changed-scope-checks.md) | Accepted | 삭제 전용 legacy ledger 넷 철거, merge-base 변경 범위 검사와 파일 머리 `@boundary-waiver`, 병렬 단일 드라이버 `architecture:check`와 `--changed` pre-commit (0020·0023·0035의 ledger 조항 대체, Web 폴더 꼴 규칙의 "ledger 없음"은 [0075](0075-web-work-and-kind-folders-checked-by-import-graph.md)가 대체) |
| [0043](0043-session-lock-and-commit-boundary-guard.md) | Superseded | agent workflow 가드를 명령 가로채기 lease에서 worktree 세션 잠금(holder)과 pre-commit·pre-push의 branch↔claim 검사로 바꾸고, 명령 분류기·lease 만료·writer 결박을 삭제 (2026-08-30 workflow 설계 §4.1·§6과 0026 결정 3의 허용 목록 운영 대체) |
| [0044](0044-route-segment-slice-structure.md) | Accepted | route segment 내부를 `_features/<name>/{ui,model,lib}`와 `_widgets/`로 나누고 `lib`의 React·`model`의 JSX·`ui`의 비렌더 모듈을 검사하며, 두 화면 이상이 쓰는 도메인 표시 조각을 위한 `entities/` 층을 둔다 ([0023](0023-nextjs-web-modular-boundaries.md)의 segment private 조항과 층 목록을 보완, segment 안 배치와 결정 5는 [0075](0075-web-work-and-kind-folders-checked-by-import-graph.md)가 대체) |
| [0045](0045-server-module-presentation-seam.md) | Accepted | 서버 모듈 안에서 wire 직렬화는 `presentation/http/*.presenter.ts`, 모듈 공통 wire 도우미는 `platform/http/wire.ts`, 캐시·재시도 장식자는 `infrastructure/<concern>/`, 모듈 공통 실패는 모듈 이름, 경계 숫자는 domain 상수가 소유한다 |
| [0046](0046-telemetry-wire-correlation-and-alert-origin.md) | Accepted | 계측은 OpenTelemetry 규격, 상관 식별자는 W3C trace context, 파이프라인 진실은 PostgreSQL이고 지표는 파생물이라 업무 알림은 DB에서 내며, 멈춤은 기대 문장으로 잡고 생존 확인만 클러스터 밖에 둔다 (저장·대시보드·프론트 오류 도구는 교체 가능한 자리) |
| [0047](0047-relative-import-depth-and-alias-resolution.md) | Accepted | 상대 경로 import는 `../` 한 단계까지, 별칭은 각 패키지의 module 체계가 이미 소유한 해석기(`apps/web`의 `@/`)만 쓰고 나머지는 구조로 해결하며, 해석기가 없는 `apps/server`·`packages/contracts`는 module format 정리를 조건으로 검사에서 뺀다 (판정은 [0042](0042-legacy-ledger-retirement-and-changed-scope-checks.md)의 변경 범위) |
| [0048](0048-workspace-region-preference-on-eat-eligibility-areas.md) | Accepted | 워크스페이스 관심 지역을 eaT 참가제한지역 코드로 저장(행안부 canonical은 유지하고 매핑은 미룸), 계층은 조회가 아니라 선택 시점의 입력 보조, 제한지역 미관측은 목록에 남기고 표본 수를 매칭·미관측으로 분해, 저장 전 실제 조회 미리보기 |
| [0049](0049-supplier-identity-is-observed-per-submission.md) | Accepted | 사업자번호는 계정의 영구 속성이 아니라 투찰 시점의 관측이며, 계정→party 영구 링크를 없애고 그 시점의 party를 투찰이 소유한다 (0033 §1의 영구 링크 전제를 대체하고 party 유일 키는 유지) |
| [0050](0050-verification-authority-and-merge-gate.md) | Accepted | `main`은 서버가 보호하고 병합 판정은 CI 하나만 하며, 검증은 질문이 다른 세 고리(작업 중·병합 전·릴리스)로 나뉘고 같은 검사를 두 고리에서 돌리지 않는다 (0024의 권한 근거를 대체하고 태그의 prod publication 결론은 유지) |
| [0051](0051-dev-overlay-and-unsigned-main-image-lane.md) | Accepted | manifest를 `infra/base` + `infra/envs/{dev,prod}`로 가르고 이미지 레인을 둘(`main` 병합의 비서명 dev 레인, 태그의 서명 prod 레인)로 나누며 dev는 소스를 부르지 않는다 |

| [0053](0053-negative-observed-bid-rates-and-failed-window-advance.md) | Accepted | 관측 사정률(`ObservedBidRate`)은 음수도 보존하고(2026-03 창 명단의 -2507.667 등 6건이 창 전체 발행을 막았다), `backfill_coverage`가 발행 실패 수를 들어 전진이 그 창을 다시 받지 않으며 기대가 replay까지 그 사실을 든다 |
| [0054](0054-violation-ledger-and-renotification.md) | Accepted | 위반은 `monitoring.violation`·`notification` 표에 이력으로 남고(R2 JSON은 이관 뒤 폐기), "한 통으로 묶기"는 유지하되 "해소까지 반복 안 함"은 폐기해 critical은 60분마다·나머지는 아침 요약으로 다시 든다. main이 5일 빨간 채 억제된 2026-09-16 실측 |
| [0055](0055-source-hold-across-scheduled-runs.md) | Accepted | 소스가 우리를 막으면(`SOURCE_THROTTLED`) 그 결정을 `ingest.source_hold`에 지수 backoff로 적고 다음 정시 실행이 읽는다 — 전진은 조용히 건너뛰고 poll-open은 소스 호출 0회로 실패한다. "진도는 파생, 결정은 저장"(ADR 0052 경계 추가) |
| [0056](0056-out-of-contract-auxiliary-observation-is-unknown.md) | Accepted | 보조 관측 한 칸이 계약 밖이면 그 칸만 `unknown`이고 줄·레코드·발행은 산다 — 첫 대상은 명단의 `EFT_ALL_AMT`. 정체성과 필수 사실은 관용하지 않으며 모름으로 내린 칸은 실행 로그에 남긴다 |
| [0057](0057-duplicate-eligibility-area-code-is-one-area.md) | Accepted | 참가제한지역에 같은 `PDLC_CD`가 두 번 오면 같은 지역을 두 번 말한 것이다 — 먼저 온 줄을 남기고 합친 사실은 실행 로그에 남긴다. 판정은 코드 하나이고 라벨은 다듬지 않는다 |
| [0058](0058-analysis-charts-use-echarts.md) | Accepted | 분석 그림은 Apache ECharts로 그린다 — 0031 3항을 분석 그림에 한해 대체. 트레이딩뷰는 같은 시각 여러 점을 거부하고, 그림이 중심인 제품이라 번들보다 기간 막대·선택·확대를 우선한다. 쓰지 않는 lightweight-charts·recharts는 지운다. 확대·이동 없는 관측 점그림은 0117이 부분 대체 |
| [0052](0052-backfill-progress-recovery-and-advance.md) | Accepted | 수집 단계마다 주소가 다르므로(목록은 날짜, 상세는 아이디, 정규화·발행은 관측·릴리스) 복구는 소스 요청이 0인 뒤 단계부터 보고, 발견 축은 날짜로 유지하며(아이디 밀도 10.08% 실측) 진도는 `ingest` 사실에서 파생하는 view 하나가 소유하고 전진은 floor date를 선언한 CronWorkflow가 한다 |
| [0059](0059-dataplane-transaction-ownership.md) | Accepted | dataplane 저장소는 읽기까지 명시적 트랜잭션 블록 안에서만 커서를 얻고 IDLE 연결에서만 시작하며, 실패는 원 연결을 먼저 되감은 뒤 별도 연결로 적는다. 상태 전이는 전이 행 수나 다시 센 값으로 대조하고, 관용구로만 있던 규칙은 정적 검사로 강제한다(EAT-264·273·274의 조용한 롤백 세 번) |
| [0060](0060-history-marts-on-schedule.md) | Accepted | 발행 DAG의 mart 단계는 열린 공고 스냅샷만 만들고, 과거 기록 mart(회차 요약·낙찰률 분포)는 `eatbid-history-marts` 예약이 매일 07:40·12:40·16:40·20:40 KST에 최신 발행까지 한 번에 반영한다 — 같은 mutex, 새 발행이 없으면 아무것도 안 함. "최신 관측 반영 안 됨"은 스냅샷 build에서 읽고, `mart.build`에 채우기 시작·끝(`clock_timestamp()`)을 남긴다. 발행마다 전량 재빌드가 poll-open 한 회차를 36~46분으로 늘려 하루 72회 중 5~24회만 돌았다 (0034의 "빌드는 `marts` 단계에서만" 문장을 대체) |
| [0061](0061-record-scoped-exclusion.md) | Accepted | 레코드 한 건에 갇힌 위반은 그 정규화 레코드 전체만 발행에서 빼고 `ingest.publication_exclusion` 원장에 적는다 — 창 전체 결함은 여전히 발행을 막고, 허용 수는 `min(50, max(1, floor(1% × N)))`, 등식은 `expected = published + excluded`. 30일 발행 실패 22건이 모두 레코드 단위(최대 5건, 0.039%)였고 창 복구에 5~170시간이 걸렸다 (0053·0056의 부분 발행 기각 항과 0049 결정 6의 수량 등식을 대체) |
| [0062](0062-recommended-bid-in-scope.md) | Accepted | 추천 투찰가(특정 금액 지목)를 판단 재료로 들인다 — 근거(규칙 버전·검증 기간·예상 승률)와 입찰 시점 관측값만 쓰는 조건은 유지하고 자동 투찰은 계속 밖. 2026-10-07 재검증에서 투찰 위치 규칙이 2026년 봉인과 9월 운영 자료로 재현됐다 (0002 경계 조항의 추천가, 0027 결정 1과 추천가 배제, 0030 "❌ 추천가" 항을 대체. 결정 1의 입력 부분은 [0077](0077-extension-fills-amount-on-user-click.md)이 대체) |
| [0063](0063-supplier-label-lives-on-the-submission.md) | Accepted | 업체명(`SHIPPER_NM`)은 그 이름이 관측된 투찰 행의 `core.bid_submission.supplier_label`에 둔다 — 이름 관측 표의 93%(약 4,750만 행·색인 셋)가 투찰 한 줄마다 이름 한 줄이었고 읽는 곳은 같은 관측으로 다시 만나는 명단 조회 하나였다. 기관·지역 라벨은 그대로이며, 기존 행은 마이그레이션이 아니라 업체 범위로 나눠 커밋하는 `backfill-supplier-labels`가 채운다 (0033 §1의 업체명 자리 문장을 대체) |
| [0064](0064-results-only-collection-lane.md) | Accepted | 개찰 결과는 평일 오전 5분마다 도는 전용 수집 줄(`poll-results`)이 받는다 — 목록은 다 읽고 상태 라벨이 바뀐 공고의 상세만 부르며, 기준 release를 모드별로 골라 정시 수집 기준을 흐리지 않고, 자기 semaphore key를 쓰고 marts는 잇지 않는다 (0037의 기준 선택을 보충) |
| [0065](0065-latest-revision-is-latest-observation.md) | Accepted | 공고 시도의 최신 개정본은 개정본 번호가 아니라 관측 번호 순으로 고른다 — 재처리가 옛 관측을 늦게 투영해 2026-09 회차 대부분이 낙찰 전 상태로 보였다. 서버·mart 규칙을 한곳에 두고 mart 계산 판을 `mart-r12`로 올린다 (domain-and-data의 "최신은 id 최대" 문장을 대체) |
| [0066](0066-recommended-bid-shows-assessment-rate.md) | Accepted | 추천 투찰가는 eaT에 넣는 사정률을 앞에 두고 기초금액 대비 %·원 단위 금액을 이름 붙여 함께 보인다 — 사정률은 응답 값으로 정확히 나눠 계산하고 나누어떨어지지 않으면 지어내지 않는다 (0062의 "원 단위 금액으로 낸다" 문장을 대체) |
| [0067](0067-morning-habit-pick-computed-on-request.md) | Accepted | 아침 갱신은 요청 때 그때까지 보인 사실로 서버가 계산하고 저장하지 않는다 — 단골은 고정 목록 대신 직전 180일 시장 공고의 30% 이상에 나온 업체로 정하며, 분석 엔진과 1,204건 같은 답을 내도록 fixture로 묶는다(서버 규칙 성적 +6.59) |
| [0068](0068-bid-display-ledger.md) | Accepted | 서버가 화면에 내보낸 방법별 추천 금액(화면 숫자 그대로)을 `app.bid_display_record`에 남긴다 — 같은 값이면 한 줄, 쓰기 실패는 응답을 막지 않고 경고만 남기며, 장부 이전의 과거 달은 다시 계산한 값임을 밝혀 보인다 |
| [0069](0069-collection-self-heals-stuck-locks.md) | Accepted | 모든 수집 예약에 실행 시간 상한을 두고, 재시작으로 죽은 단계가 쥔 Argo 자물쇠는 전용 계정의 10분 예약이 Terminate와 결과 보고 표시로 푼다 — 이미 끝난 회차가 남긴 자물쇠는 사람에게 남기고, 감시와 풀기는 같은 판정 함수를 쓴다 |
| [0070](0070-concurrent-projection-with-reference-locks.md) | Accepted | 공고 투영과 재처리는 발행 mutex 없이 동시에 돈다 — 발행은 여전히 한 거래로 통째로 반영하고, 함께 쓰는 공유 행(코드값·기관·업체·공고)은 서로 막지 않는 참조 잠금으로만 잠그며, 새 행 경합은 on conflict와 기관 코드 advisory 잠금으로 푼다. 기준정보 투영만 자기들끼리 mutex로 줄을 선다 |
| [0071](0071-market-seat-and-auction-amount-assignment.md) | Accepted | 추천 금액을 받을 권리는 시장 자리(eaT 참가제한지역 코드 × 품목 코드, 정확 일치)이고 공고 하나는 워크스페이스 한 곳만 받는다 — 우선권 시작일이 이른 자리가 맡아 자리가 살아 있는 한 마감까지 유지하고, 배정을 금액보다 먼저 기록해 실패하면 금액 없이 응답하며, 마감 뒤 확정·정정 줄로 남긴다. 사업자번호와 자리 기간 겹침은 `btree_gist` 제약이 막고, 운영자 잠금은 배정 확인으로 바뀐다 (0062의 "누구에게 보일지는 기능마다" 중 추천 금액을 대체) |
| [0072](0072-main-item-restriction-as-seat-item.md) | Accepted | eaT `MN_TRMT_LMT_YN`(주요 취급 품목 참가 제한)을 원천 코드로 저장하고, 품목 제한이 없는 공고는 (참가제한지역, "품목 제한 없음") 자리가 받는다 — 제목 짐작과 지역만 배정은 기각, 인증 종류 `CERT_KND_CD`는 저장만 한다 (0071 결정 1·2의 품목 정의와 "품목 없는 공고는 금액 없음"을 대체) |
| [0073](0073-github-issue-as-work-source.md) | Accepted | 일의 원천을 GitHub issue 하나로 두고 가지 `<type>/<N>-<slug>`·PR `Closes #N`으로 잇는다 — Linear·claim·세션 잠금과 session hook을 삭제하고 한 일에 한 writer는 규칙으로만 지킨다 (0043 전체와 0026 결정 6의 claim 실행 대체) |
| [0074](0074-bid-value-shows-base-relative-percent.md) | Accepted | 사장님 화면의 투찰 값은 기초금액 대비 % 하나로 크게 보이고 사정률을 앞세우지 않는다 — 하한율 묶음 머리가 분모를 말하고 원 금액은 주 값이 아니다 (0066 결정 1·2 대체, 계약·서버는 그대로) |
| [0075](0075-web-work-and-kind-folders-checked-by-import-graph.md) | Accepted | Web 화면 바로 아래는 Next 파일·로더 `load-*.ts`와 밑줄 종류 폴더(`_components`·`_hooks`·`_remotes`·`_utils`)만, 일 폴더 `_<일>/`·entity·capability 안은 종류 폴더 한 겹이고 이름이 종류를 고른다 — 다른 화면 사사 파일·ADR 0023 층 방향·entity 사이 import·일 폴더와 조각 순환을 `lint:web-boundaries`가 막고 옛 위반은 줄어들기만 하는 기준 목록에 싣는다 (0044의 segment 안 배치·결정 5와 0042의 "ledger 없음"을 이 규칙에 한해 대체) |
| [0076](0076-learned-pick-as-recommended-amount-engine.md) | Accepted | 학습 모형(K2)이 고른 하한 90% 공고별 값을 "학습 맞춤"으로 낸다 — dataplane이 매달 학습·매일 저녁 계산해 mart(모형·값 build)에 두고, 서버는 값이 없거나 공고 입력이 바뀌면 이번 달 맞춤으로 물러서며 그 사실을 응답·장부에 남긴다. 계산 대상은 (워크스페이스, 업체) 스위치가 켜진 업체뿐(워크스페이스마다 하나, dataplane이 app 스위치 표 하나를 읽음), torch는 `learn` 이미지 꼴에만 |
| [0077](0077-extension-fills-amount-on-user-click.md) | Accepted | 확장은 사용자가 누를 때만 eaT 입찰금액 칸 하나를 채운다(0062 결정 1의 입력 부분 대체, 제출·서명은 사용자) |
| [0078](0078-browser-extension-as-fourth-deployable.md) | Accepted | 브라우저 확장을 네 번째 배포 단위 `apps/extension`(WXT·MV3·크롬 사이드 패널)으로 — eaT를 아는 칸은 어댑터 하나, 가짜 eaT로 시험, 저장 주소 금지 검사, zip 배포(0008의 "배포 단위 셋" 문장 대체. 결정 6 배포는 [0079](0079-extension-distributed-via-chrome-web-store-unlisted.md)가 대체) |
| [0079](0079-extension-distributed-via-chrome-web-store-unlisted.md) | Accepted | 확장은 크롬 웹 스토어 비공개 링크로 배포한다 — 스토어 zip은 manifest key를 빼고, id는 스토어 것 하나로, CI가 `wxt submit`(API v2·서비스 계정)으로 제출, 개인정보처리방침은 사이트 `/privacy`(0078 결정 6 대체) |
| [0080](0080-release-reuses-same-tree-validation.md) | Accepted | 릴리스는 같은 tree를 초록으로 검증한 validate 회차(main push 또는 병합된 PR)를 증거로 받는다 — `workflow:tag`는 main 회차를 기다리지 않고, 태그 빌드는 validate와 겹치는 시험을 건너뛰며, PR CI의 무거운 job은 서버 시험 shard 셋·dataplane·나머지로 나눠 집계 job이 required 이름을 잇는다(0050 결정 3의 적용, merge queue는 개인 저장소라 불가) |
| [0081](0081-merge-is-release-without-migrations.md) | Accepted | 마이그레이션 없는 `main` 병합은 자동으로 다음 patch 태그를 만들고 태그 ref에서 build.yml을 dispatch한다 — 마이그레이션·검증 증거 없음은 issue로 보류, promote는 "main이 품고 deploy/prod보다 옛것이 아님", 빌드는 저장소 전체 한 줄(0050 결정 6의 "매 병합마다 움직이면 안 된다" 대체) |
| [0084](0084-small-transactions-and-database-owned-locks.md) | Accepted | 백필·재처리 반영을 발행 하나 = 거래 하나에서 공고 회차 묶음 커밋 + 체크포인트로 나누고, DB를 지키는 Argo mutex를 PostgreSQL advisory lock으로 옮기며, 매시 pg_dump를 WAL 연속 백업으로 바꾼다(단계 0~5, 각 단계가 없애는 수동 장치 명시) |
| [0085](0085-postgres-on-cloudnativepg.md) | Proposed | 운영 PostgreSQL을 CloudNativePG `Cluster` 한 인스턴스로 옮기고 매시 `pg_dump`를 Barman Cloud Plugin의 WAL 연속 보관(R2, 30일 PITR)으로 바꾼다 — 복제본 없음(단일 노드), `app`만 일 1회 논리 덤프, 논리 import로 밤 창 하나에 이전, 접속 이름 `postgres:5432` 유지 |
| [0086](0086-post-deploy-check-and-release-checks-in-pr.md) | Accepted | 서버는 모든 응답에 `x-eatbid-build`를 붙이고 build.yml `verify-production`이 promote 뒤 공개 주소에서 반영을 기다려 주요 화면·API의 코드와 3초 예산을 잰다 — 실패는 issue 하나와 빨간 job, 자동 되돌리기 없음; 릴리스 전용 delivery 계약·Argo lint·Trivy를 바뀐 경로에 따라 PR CI에서도 돌린다 |
| [0087](0087-argo-hands-off-operations.md) | Accepted | 백업·과거 기록 mart 시간에는 전용 AppProject `eatbid`의 deny sync window가 동기화를 미루고, 예약 멈춤은 Git이 소유하며(ignoreDifferences 없음), 모든 ttlStrategy에 secondsAfterCompletion을 둬 Error 회차도 거두고, WorkflowTemplate의 기본 entrypoint를 없애 손 백필은 `pnpm ops:backfill`로만 낸다 — 자물쇠 풀기 예약은 upstream 결함(#17865)이 열려 있어 남긴다 |
| [0089](0089-account-pass-gates-values.md) | Accepted | 값을 받는 조건은 계정 이용권 하나(켜짐/꺼짐 + 기간)이고 그 계정의 모든 사업장이 eatbid가 값을 내는 공고에서 값을 받는다 — 시장 자리·claim·배정·스위치는 받나 안 받나 판정에서 빼되 표는 남기고, 다른 이용권 계정과 겹친 사업자번호는 운영자가 정할 때까지 값을 막는다. 사업장 여럿인 계정의 값 모양(학습 맞춤 한 업체 + 집 안 나눔)은 그대로 두는 것을 추천한다. 공고당 한 곳은 강제하지 않고 실제 투찰 기준 고객 사이 겹침을 업체당 낙찰 몫으로 재며, 판정 교체 전에 이용권을 옮기고 서버를 확장보다 먼저 배포한다 (0071 결정 1·2·3·6·9, 0072 배정 규칙, 0076 결정 3·7 일부, PDR-0010을 대체 예정) |
| [0090](0090-value-models-behind-one-port.md) | Accepted | 값 모델(B0·K2, 연구 판정 통과분만)을 서버 port 하나·dataplane 계약 하나 뒤에 두고 업체 예외 지정(없으면 늘 하나 살아 있는 전국 기본 줄 — 우리 추천, 지금 `k2`)으로 고르며, 이용권 승인과 값 방법을 떼어 스위치 없이 이용권만으로 값이 나오게 한다(2026-12-10 개정) — 켜진 업체의 앞으로 오는 공고(직전 석 달에 넣은 참가제한지역)에 모든 모델 값을 누적 그림자 기록(mart, 회수 안 함)하고, 이미 보인 값은 장부 첫 줄로 마감까지 고정하며, 성적은 모델 버전·출처(재생/앞으로 기록) 단위로 내고, 다른 모델이 앞으로 기록에서 95% 운 구간 밖으로 두 달 연속 앞서면 검증 화면이 알리고 사장님 승인으로 다음 달 1일부터 최소 3개월 바꾼다 (0076 결정 3·6·12 대체) |
| [0091](0091-migrations-retry-locks-and-release-automatically.md) | Accepted | migration Job은 잠금을 못 얻으면(55P03) 되감고 30초 쉰 뒤 처음부터 다시 한다 — 시도당 `lock_timeout` 2초, 마감 55분·120회, Job 시한 65분. 마이그레이션이 든 병합도 자동 릴리스하되 지우기·이름·타입 바꾸기·행 고치기·큰 표 훑기·판정 불가 문장은 `migration-safety.mjs`가 결정적으로 사람에게 넘기고, 마이그레이션 릴리스의 배포 후 확인 마감은 85분, 평일 수집 회피는 없앤다 (0081 결정 1의 "마이그레이션이면 보류" 대체) |
| [0092](0092-collection-expectations-in-one-ingest-table.md) | Accepted | 수집 기대값(주기·최소 건수·실제 수집 신선도·판정 창)은 `ingest.collection_source` 한 표가 규칙 버전·근거와 함께 소유하고 마이그레이션 시드로만 바뀐다. 감시 평가기가 판정하고 관제 화면은 같은 행·`ingest.run`·위반 원장을 읽기만 한다. 서버 읽기 권한은 readiness를 넓힌 서버와 같은 릴리스에 연다 |
| [0093](0093-recommended-value-one-business-per-auction.md) | Proposed | 추천 값은 계정의 사업장 하나(지금의 학습 업체, `learned_pick_value_target` view)만 받고 나머지는 `no-pass`(이용권 계정이면 입금 안내 없음). 넣을 공고 목록은 받는 사업장 지역, 시장은 받는 업체 하나, 모든 장수와 근거는 한 장(두 장·예비·규칙 순위별 사업장 값·집 안 조율 값·집 단위 아침 갱신 제거), 방법 version 셋 올림, 장부 업체 열 채움, 소비자 없는 `getMyBidReview` 삭제. 운영자 상태 하나·/work 카드 판정. 공고마다 받는 사업장 고르기·계정 묶음은 변호사 의견 뒤로 (0067 결정 3 일부, 0068 결정 5, 0076 Context·결정 6 일부, 0089 결정 1·4·7 일부, 0090 결정 5 일부 대체 예정) |
| [0094](0094-operator-tasks-derived-and-operator-records-append-only.md) | Proposed | 운영 할 일 다섯 종류는 저장하지 않고 읽을 때 사실에서 만든다 — 연락 기록·다시 연락할 날·영업 안 함은 추가 전용, 업체 전화번호는 지울 수 있는 현재값, 지역당 한 고객은 두 사업장의 공고 집합이 겹치는 수로 잰다. 범용 감사 표·지역 담당 표는 두지 않는다 |
| [0095](0095-billing-ledger-separate-from-pass.md) | Proposed | 청구는 이용권과 다른 장부다 — 계정마다 기간 있는 요금 약정(성과형·월 고정·0건 달 면제). 성과형 대상은 마감 시각에 계정에 등록된 사업장이 이용권 기간에 마감한 하한율 90% 공고(최신 개정본)의 낙찰 전부이고, 값을 그대로 넣었는지·열어 봤는지는 보지 않으며 장부 없는 줄은 운영자 확인 표시만 붙는다. 청구 달은 마감 달, 한 회차는 모든 계정을 통틀어 한 번(`auction_attempt_id`). 청구서는 기준 관측·계산 버전·근거 줄을 남기는 스냅샷이고 세금계산서 뒤에는 수정세금계산서와 다음 청구 감액으로 고친다. 운영자가 누를 때 만들고(예약 작업 없음), 1단계 계좌이체·홈택스 → 2단계 포트원 가상계좌·팝빌, 카드 없음. 성과형 이용권은 사유 `계약`으로 12개월 (0089 결정 2 사유 목록에 `계약` 추가) |
| [0096](0096-readiness-from-existing-facts-and-public-help.md) | Accepted | 처음 쓰는 길의 준비 상태(사업장 수·이용권·첫 eaT 관측)는 새 고객 조회 operation 하나가 기존 사실(`app.account_pass`, `app.business_eat_observation`)에서 읽는다 — 새 표·확장 연결 명령은 만들지 않고 기존 strict 응답에 key를 더하지 않는다. 도움말은 web이 소유하는 공개 `/help` 하나이고 문의는 공개 사업자 정보에서 읽으며, 상태 사전 표지마다 `help` anchor를 둔다. 확장은 첫 설치 때만 패널 여는 글을 연다. 배포는 서버 → 웹 → 확장 |
| [0097](0097-monthly-report-issued-from-replay-and-ledger.md) | Accepted | 고객 월간 성적 리포트는 value_check 안의 새 계정 단위 재생기(그 공고에 넣은 집 사업장만 함께 바꿈, 최저가 낙찰 공고만)로 mart에 계산한다 — 열은 공고마다 값 하나: 실제·eatbid 값(쓴 뒤는 투찰 전에 보인 장부 값, 그 밖은 공고 마감 때 배포된 버전으로 다시 계산한 값)·평소 방식 값(전국 공식 값 + 쓰기 전 석 달의 차이 가운데값, 고정 자리의 기울기 검사로 거름). 모든 값은 마감 전 관측과 그때 배포된 버전만 쓴다. 장부는 사업장마다 보인 값을 업체 열과 남기도록 보충하고(0068), Argo 단계의 server 확정 명령(전용 DB 역할·SA)이 정의 묶음·(정의 묶음, 개찰 달) 줄 이력·줄을 가리키는 리포트 버전을 app에 남긴다(app 정의 확장, mart 회수 예외 없음, dataplane은 app에 안 씀). 평소 방식 값 기준값 버전 고정이 유일한 예외. 0068 결정 5 일부 대체(장부 방법 값은 보충), 성적의 석 달 판을 걷는다. 표지는 쓴 뒤 기간·보인 값 공고만의 서버 판정 하나, 발송은 별도 ADR |
| [0099](0099-firm-lookup-reads-firm-round-mart.md) | Accepted | 업체 조회는 하루 한 번 빌드하는 과거 기록 mart 둘(공고×업체 24달 `firm_round_entry`, 업체 한 줄 `firm_directory`)에서 읽고, 낙찰자는 `org_round_summary`와 같은 판정 조각으로 같은 빌드 안에 둔다. 업체 URL 정체성은 `supplier_party_id`, 이용권 상태는 200 결과 union, 정정 요청 닫힘은 `app` 상태로 모든 이름 노출에 함께 들어간다(core 사실은 지우지 않음). 2026-12-14 측정 뒤 Accepted(첫 조각은 `firm_round_entry`와 밤 21:36 예약, #935) |
| [0101](0101-evidence-value-in-contracts.md) | Proposed | 값·지표의 근거(숫자의 나이인 기준 시각과 그 원천, 신선도, 기간, 센 것과 뺀 것, 판정 정책의 `enough`·`withheld`·`not-assessed`, 계산 참조, eaT에서 읽은 시각)는 `packages/contracts`의 근거 값으로 응답 머리에 묶음으로 싣는다 — 원천은 결정 2의 표 하나가 정하고 빌드 숫자에 요청 시각을 내지 않으며(요청 때마다 다시 고르는 맞춤 값은 시각 없음), 서버는 글 없이 구조값만 내며 웹·확장의 순수 글 함수가 그린다. `include`를 배열 꼴로 넓혀 `evidence`를 opt-in으로 받고 서버를 먼저 별도 릴리스로 배포한다. 부분 기간 창도 서버가 싣는다. 차트 틀은 근거를 필수 prop으로 받는다. 넣는 화면에도 학습 값 아래 계산 시각 한 줄을 둔다(0076 결정 8 일부 대체, 추천안 채택(사장님 2026-12-11)) |
| [0103](0103-single-host-operations-baseline-before-customers.md) | Proposed | 고객 전 운영은 집 PC 단일 호스트 VM을 유지하되 계정 장부를 채우고, 복구를 증명하고, 바깥에서 지켜본다 — 복구 목표를 상황별로 나눠 리허설로 잰 값만 말하고, 데이터 리허설 달마다·전체 리허설 분기마다(운영과 분리된 클라우드 cold standby, 리허설 전용 overlay)를 경보로 지키며, `app` 논리 덤프와 암호화한 Secret 사본을 R2 밖 다른 공급자에 두고 R2는 접두사별 bucket lock으로 지키며, DB를 한 번 읽는 공개 상태 확인을 밖으로 부른 뒤에만 ping하는 바깥 하트비트로 모으고, 호스트 패치를 달마다 받고, 운영 클러스터의 남의 작업 자리를 정하며, 클라우드 상시 이전은 다섯 조건으로 연다 (0012 일부 대체, 0085 결정 2의 base backup 주기를 매일로 제안) |
| [0106](0106-map-aggregates-and-tile-layout.md) | Accepted | 지도 화면(#553)은 갈래마다 자기 지역 체계로 센다 — 학교와 공고는 eaT 공고지역(시도·시군구), 참가제한지역별 업체·낙찰 소식은 그 참가제한 코드를 포함한 공고로 세고 두 체계를 섞지 않는다. 집계는 mart 하나(공고 수·참여 중앙값·금액 중앙값·낙찰 수·그 코드만 연 공고 수, 합계·고유 업체 수 없음), 낙찰 소식 줄은 공고 장부 port에 지역으로 고르는 길을 더해 읽고 결과는 결과 화면의 다섯 말을 그대로 쓴다. 칸 배치표는 체계마다 `core`에 (배치, code_value_id, 행, 열)로 release 적재하고 web은 선언하지 않는다. 외부 업체 연락처는 raw 뒤 `core` 연락 관측, 운영자 API만 읽는다 |
| [0109](0109-api-time-budget-inner-shorter.md) | Proposed | API 시간 예산은 안쪽이 더 짧다 — DB `statement_timeout` < API 요청 예산(풀 대기 포함) < 웹 fetch 예산을 operation 묶음마다 두고 순서를 시험이 단언한다. 풀 크기 식을 문서에 둔다 (0084의 API statement_timeout 16초 값·순서 대체 제안) |
| [0110](0110-source-call-limit-held-by-database.md) | Proposed | eaT 호출 자리(레인별 동시성 상한)를 Argo semaphore 대신 PostgreSQL advisory lock 자리로 쥐고, backfill 파드 입장 줄은 workflow 안 `parallelism`으로만 남긴다. 채택되면 0084 결정 2의 "source semaphore는 Argo에 남긴다"를 대체한다(가이드 대조 #572) |
| [0112](0112-merge-queue-target-and-automatic-train.md) | Accepted | 병합 순서는 사람이 아니라 기계가 정한다. 목표는 무료 조직으로 옮긴 저장소의 GitHub merge queue(`validate.yml`은 `merge_group`을 미리 받는다, 이전·요금제는 사장님 확인 뒤)이고, 그 전에는 총괄 세션이 자기 gh 인증으로 `pnpm workflow:train`을 돌려 자동 병합을 켠 초록 BEHIND PR을 한 번에 하나씩 최신화한다. 큐를 켜는 날 strict를 끈다 (0050 결정 1의 "병합 전 최신화 필수"를 그날 대체) |
| [0113](0113-read-latency-caching-by-layer.md) | Proposed | 조회 지연은 엣지·HTTP 헤더·서버 재사용·DB를 계층마다 따로 고친다 — 엣지는 정적 자원만(HTML·`/api`는 두지 않음), 서버 재사용은 키가 답을 정하고 요청자와 무관한 공개 사실 port에만 두며 창이 지금에서 끝나면 닫힌 달만 활성 build 키로 재사용(첫 적용 업체 장부, 운영 diff 0줄·적중 시 DB 2초→2ms), DB 메모리·백업·색인은 사람이 정한다 |
| [0114](0114-value-model-lifecycle-and-user-choice.md) | Accepted | 값 모델은 contracts 등록부 한 줄과 dataplane 구현 하나로 들어와 등록·그림자·성적·판정·선택지·추천 후보·은퇴 일곱 단계를 밟는다 — 사용자가 사업장마다 고르고(`app.value_model_choice`, 바꾼 뒤 게시 공고부터) 고르지 않으면 우리 추천(전국·업체 줄)이 나가며, 순서는 사용자 선택 → 업체 추천 → 전국 추천 → B0이다. 고르기 화면은 등록부에서 만든 목록과 사업장의 최근 12달 재생 성적(실제 대 모델, 넣은 공고 30건 미만은 전국 성적을 따로)을 보이고, 은퇴한 모델을 고른 사용자는 추천으로 돌아간다. 모델 id 글자 검사·구현 짝 검사가 "모델 코드와 등록 한 줄"을 지킨다 |
| [0115](0115-auction-event-drives-collection-and-values.md) | Accepted | 공고 하나가 사건이다. 최상위 SLO는 "공고가 투찰 가능해진 뒤(게시와 입찰 시작일 중 늦은 쪽) → 화면에 공고와 값이 함께 보임" 24시간 p95 10분·p99 30분 하나이고 공고마다 다섯 시각으로 사람 손 없이 잰다. 새 공고는 같은 WorkflowTemplate의 24시간 2분 감시 줄이 감지하고, 발행 하나가 DB에 사건으로 적히고, 그 사건이 제출하는 별도 Workflow가 개정본의 값(입력 열 키 원장)과 사업장 파생값을 잇는다. 정해진 회차(17:10·21:10 등)는 재대조로만 남고 시험·경보가 두 길의 같은 답을 증명한다. Argo Events·작업 큐는 들이지 않는다 (0076 결정 4의 값 시각, runtime §2.5 SLO, 0054 결정 1 일부를 대체) |
| [0116](0116-seat-taken-with-pass-and-scopes-values.md) | Proposed | 자리는 이용권 발급·연장·취소·해지 command와 같은 transaction에서 쓰고, 찬 자리 판정은 겹침 금지 제약(`market_seat_no_overlap`)이 한다 — 서버가 주인을 미리 읽어 200 union `seat-taken`으로 거절, 경합이면 이용권 줄까지 되돌린다. 값은 이용권이 살아 있고 그 공고에 내 자리가 걸릴 때만 낸다(주인 둘이면 먼저 잡은 쪽, 품목 미확인은 fail-closed, 서버 `businessValueFor`에서 판정). 새 자리 상태는 `active`만, 옛 운영자 자리 API 다섯을 걷고 자리 지도·업체 자리 후보 읽기 둘(mart 파생물)을 더한다. 쓰기·읽기 먼저, 값 문은 자리를 잡은 뒤 배포 (0089 결정 1과 결정 3의 자리 표 부분 대체) |
| [0117](0117-small-observation-dot-charts-stay-inline-svg.md) | Accepted | 점마다 키보드 초점이 가고 확대·이동이 없는 관측 점그림(학교 산점도, 공고 상세 명단 점)은 ECharts 없이 우리가 그린다 — 0058 결정 1을 이 그림에 한해 대체. 가르는 것은 확대·이동이 필요한가이고 점 수는 재야 할 신호다. Tab 정지는 그림 하나에 하나(roving), 글자는 SVG 밖 HTML 먼저. 시간 추이·분포 그림은 계속 0058. 쓰지 않는 `echarts`는 #728에서 지운다 |
| [0118](0118-every-registered-business-gets-its-own-value.md) | Accepted | 이용권 계정이 등록한 사업장은 모두 자기 업체의 값(K2 → 그 업체 혼자의 B0 → 전국 규칙 1순위)을 받는다 — 같은 사업장의 같은 공고 값은 어느 계정에서 봐도 같고, 계정을 넘어 빼거나 값 받는 업체 하나를 고르지 않는다. 집 안 조율·등록 순서 자리·지정 판정을 걷고, 계산 대상 view는 업체로 이어진 등록 사업장 전부, 성적 장부 몫은 이용권 기간 하나, 운영자 `learned`는 업체 연결 여부다. 겹침은 0089 결정 5의 중복 투찰 측정으로 센다 (0089 결정 4, 0076 결정 6 일부, 0090 결정 10의 지정 부분, 0093 결정 1·3·7 대체) |
| [0119](0119-pipeline-reliability-invariants.md) | Accepted | 수집·값 계산의 신뢰성은 "결과가 DB에 있는가"로 감시한다 — 0059 검사 위에 단계 영수증, 값 받을 자격은 0118과 view 하나가 정하고 등록 표에서 직접 센 `value-coverage`로 감시, 사람 운영 시험 마이그레이션은 병합 전에 시험하고 `merged-not-released`로 미배포를 알림, 칸 채움률 기준선 감시. 순서는 0110을 감시 줄 전에, 0085를 원장 회수 전에. 근거는 장애 38건 표(`operations/pipeline-reliability.md`) |
| [0121](0121-map-merged-and-intake-shown-by-polling.md) | Accepted | 지도 화면을 결과·심화 분석에 합친다. 참가제한지역 집계는 자기 이름·build의 mart `eligibility_round`(회차 × 참가제한지역 한 줄, 가운데값·고유 수·조건은 질의가 정확히 셈, 고정 기간만 미리 계산), 50건 미만은 서버가 `too-few`. 시도 지도 도형은 web 자산이고 코드 ↔ 도형은 새 CodeScheme + `core.code_mapping`, inline SVG. 수집 즉시 반영은 30초 수집 표지 폴링(활성 build 변화로 판정) + 바뀐 줄 id 읽기, SSE 기각. `수집 늦음`은 서버 판정 (0106 결정 1의 학교와 공고 갈래·결정 3·열 때 한 번 읽기 대체) |
| [0124](0124-value-model-month-selection-rule.md) | Accepted | 이번 달 선정은 직전 6개월 재생 낙찰 1등이되, 1등이 지난달 선정보다 1.5·√(1등 낙찰)건 이하로 앞서면 유지하고, 창 6달에 B0·K2·V6 성적이 다 있지 않으면 전국 1등(K2)이다. 실험실 확인 달 전국 3,855업체 모의에서 문턱 없는 1등은 모두 K2보다 1~2% 적었고 이 문턱은 손해 없이 약 2%만 바꿨다. 선정은 저장하지 않고 활성 성적에서 파생하며, 고객 값 차례는 선정 모델 → B0 → 전국 규칙(다음 변경이 0118 결정 1 대체) |
| [0123](0123-value-model-firm-month-score-in-dataplane-replay.md) | Accepted | 값 모델의 업체×달 성적은 dataplane 재생(`value_check/`)이 B0·K2·V6를 한 시장 스냅숏·같은 공고 집합 위에서 매긴다. V6는 재생용 Python 사본을 두고 서버와 같은 실험실 fixture(806건 같음)로 묶는다. 대상은 운영자 확인 대상 + 값 받는 등록 업체, 성적 키는 업체 번호다. 기존 5분 예약이 끝 달이 지난 달보다 앞선 업체를 하나씩 다시 매기고, 같은 달 실패는 다시 집지 않는다. 지난 달 K2는 보관 모형을 넣어야 생긴다 (0090 결정 8의 대상·키·한 번 계산 대체) |
| [0122](0122-value-model-v6-segment-pick-computed-in-server.md) | Accepted | 값 모델 V6(B0를 업체 자기 공고의 기초금액 대역 × 예상 참여 수 대역 칸마다 30·30 두 단계 축소로 따로 고름)를 서버 내부 use case로 계산한다. 입력은 공고 게시 때 공개되는 기초금액·구매기관·참가제한지역·공고지역과 앞 석 달 전국 참여 수 평균뿐이고, 창·70건 문턱·격자·하한 90·공고 정의는 B0와 같다. 실험실 동결본(code_hash 203321d8d98053f8)과 덧셈 순서까지 같게 두어 17,732건이 같다. 고객 값 차례(0118)는 바꾸지 않고 공개 계약·화면·확장에 잇지 않는다 |
| [0125](0125-operation-performance-budget-declared-and-checked.md) | Proposed | 공개 operation마다 성능 등급(probe·session·list·detail·extension·analysis·write·operator)을 contracts의 operation 옆 선언(`operation-budgets.ts`)으로 두고, 빠진 선언은 contracts 시험이 막는다. PR마다 합성 운영 규모 DB에서 실제 HTTP로 operation을 불러 요청당 SQL 수·planner 추정 읽는 행을 등급과 맞대고(넘으면 operation 안의 `exceeds`와 issue), 운영 `request_completed`에 `sqlStatements`를 싣는다. 지연(p95)은 운영 밖 일회용 DB에서 수집 부하를 함께 건 k6 부하 시험(Argo `eatbid-load-test`)이 지킨다. 동시 1,000명은 성수기 평일 오전 약 350 rps 모형 |

## 새 ADR 형식

```markdown
# NNNN — 제목

- Status: Proposed
- Date: YYYY-MM-DD
- Supersedes: 없음

## Context
## Decision
## Consequences
## Rejected alternatives
```
| [0126](0126-web-browser-floor-chrome-109.md) | Accepted | Web 지원 하한은 Windows 8의 마지막 Chrome 109다. 모자란 ES2023 change-array-by-copy는 `instrumentation-client`의 첫 import에서 core-js 개별 모듈로 메우고, web `lib`을 `es2023`으로 묶는다. 시험용 bun 전역이 새지 않도록 src만 보는 `typecheck:browser-floor`가 `architecture:check`에서 돈다. 예외 목록 없음. 확장은 sidePanel 때문에 114가 하한 |
| [0128](0128-replay-values-per-auction-in-score-build.md) | Accepted | 업체 재생 성적 build가 공고마다의 재생 값(모델별 배수·재생 낙찰·표본 안)을 `mart.value_model_score_round`에 달 성적과 같은 build로 쓰고 옮기며 함께 공개한다(재생 규칙 `vcr4`). 장부는 opt-in `include=replay`로 그 개찰 달 선정 모델의 값(없으면 B0, 88%는 not-offered)을 `eatbid 값이었다면`으로 낸다. 선정은 그 달 앞 6달 성적만 써 누출이 없다 |
