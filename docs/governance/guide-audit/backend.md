---
id: GOV-GUIDE-AUDIT-BACKEND
status: active
canonical_for: new-project-guide-backend-audit-ledger
last_reviewed: 2026-12-10
review_trigger: guide-backend-patterns-or-server-error-db-lifecycle-change
---

# 새 프로젝트 가이드 대조 — B. 백엔드(apps/server)

> 일: #571. 작성 2026-12-10. 기준 커밋 `d21f89c4`(origin/main).
> 대상 가이드: `C:/Users/kano/research_notes/새 프로젝트 구조 회고/guide/` 의 `코드패턴-백엔드.md`(B1–B17, B10a),
> `원칙-UI·CSS·로직·백엔드.md` §4(백엔드 10가지와 보강), 상위 폴더의 `backend-wiring-pains.md`(26건)·`patterns-backend.md`,
> 가이드 세션이 정한 세 가지(409 제약 이름, 풀 대기 503, 가장 앞단 request id).
> 이 문서는 가이드의 권위를 빌리지 않는다. 우리 규칙은 `AGENTS.md`와 Accepted ADR이 소유하고, 이 장부는 "가이드의 이 규칙이
> 우리 코드에 지금 있나"를 증거와 함께 적은 조사 기록이다.

## 읽는 법

- **상태**는 넷 중 하나다. **적용**(같은 뜻이 코드에 있고 시험이나 검사기가 지킨다), **부분**(뜻은 있으나 빈틈이 있거나 사람 손으로만
  지킨다), **미적용**(없다), **의도적으로 다름**(다르게 하기로 한 결정이 있다. 근거를 적는다).
- **증거**는 2026-12-10 기준 파일 경로와 grep 결과다. 경로는 `apps/server/src/` 를 `src/` 로 줄였다.
- **할 일**의 P1~P5는 이 issue에서 여는 PR이다(맨 아래 표). "후속"은 이 issue 밖으로 넘기는 일이다.
- 가이드는 oRPC·better-auth organization·pg-boss·node-postgres(`pg`)를 전제로 쓴 본보기다. 우리는 Nest 컨트롤러 + Zod operation 계약 +
  Problem Details(ADR 0032·0045) + Effect + drizzle/**postgres.js** + Argo(잡)다. 전제가 다른 줄은 "뜻"을 옮겨 대조했고, 옮길 수 없는 도구
  이름(oRPC `.errors()`, pg-boss `send({ db })`)만 의도적으로 다름으로 둔다.

## 1. 원칙 §4 — 백엔드 10가지와 보강

| # | 가이드 규칙(출처) | 상태 | 증거 | 할 일 |
|---|---|---|---|---|
| 1-1 | 컨트롤러는 계약 받고 유스케이스 부르는 한 줄(원칙 §4-1, B2) | 부분 | 컨트롤러가 use case를 부르지만 실패 → HTTP 예외 대응(`instanceof` 사슬)과 presenter 호출을 함께 가진다. 예: `src/modules/procurement/presentation/http/operator-value-check.controller.ts`(153줄). 업무 판단·트랜잭션·SQL은 없다(grep `transaction(`·`sql\`` in `presentation/` 0건) | 실패 대응은 presenter 이음매(ADR 0045 결정 1)라 유지. 한 줄 강제는 하지 않는다 |
| 1-2 | 트랜잭션은 application 서비스에서 한 번(원칙 §4-2, B3) | 부분 | `src/platform/database/unit-of-work.ts`(위조 불가 handle, ALS 금지)가 있으나 실제 쓰기는 adapter 메서드 안 `database.transaction(...)` 10곳(`account-identity-queries.ts:125`, `filter-combination-queries.ts:118`, `drizzle-account-pass-store.ts:292` 등) | adapter가 거래 하나를 소유하는 꼴이 ADR 0059·0084(작은 거래, DB가 잠금 소유)와 맞다. 바깥 거래 안에서 다시 열면 savepoint가 되는 함정은 P4가 막는다 |
| 1-3 | Idempotency-Key 기록을 업무 쓰기와 같은 tx에(원칙 §4-3, B4) | 미적용 | grep `[Ii]dempotency` in `src/` 0건 | 의도적으로 다름에 가깝다: 쓰기 명령은 운영자 명령·설정 저장이고, 겹친 요청은 DB 제약·상태 전이 조건(`where status=…`)으로 막는다. 결제·자동 재시도 쓰기가 생길 때 도입(후속, 요금 기능 #559 쪽) |
| 1-4 | 에러는 계약에 선언, 전역 catch-all이 본문을 덮어쓰지 않게(원칙 §4-4, B1·B10) | **부분 → P2** | 공개 오류 code는 `packages/contracts/src/common/problem-details.ts` `problemCodeSchema` 한 곳, 필터 하나 `src/platform/http/problem-details.filter.ts`. 그러나 필터가 상태별 고정 code로 **덮어쓴다**: 컨트롤러가 던진 `NAME_TAKEN`·`LIMIT_REACHED`(`filter-combination.controller.ts:71-72`), `INVALID_LEDGER_WINDOW`(3곳), `ELIGIBILITY_AREA_NOT_FOUND`(1곳)가 응답에 닿지 않는다 | P2: 필터가 실제로 내보내는 code와 다른 code를 던지면 검사기가 막는다 |
| 1-5 | 검증은 경계에서 zod로 한 번(원칙 §4-5, B1·B11) | 적용 | `src/platform/http/standard-schema.pipe.ts`(계약 schema로 입력 검증), `class-validator`·`ValidationPipe` 0건, application은 wire 타입 import 금지(`tools/architecture/check-server-boundaries.mjs`) | — |
| 1-6 | N+1 금지(원칙 §4-6, B6) | 부분 | 묶음 조회(`inArray`·`= any(`) 15개 파일. 반복문 안 await 조회는 grep으로 못 찾음. 검사기·쿼리 수 시험은 없다 | 후속(측정이 먼저: `pg_stat_statements` 경보 #346이 바닥) |
| 1-7 | 목록은 keyset이 기본(원칙 §4-7, B6) | 부분 | 분석 이력은 cursor(`src/modules/procurement/application/find-analysis-history.ts`). 운영자 고객 표만 `limit … offset`(`operator-customer-queries.ts:263`) | 운영자 고객 표는 쪽 번호·전체 수가 필요한 수백 행 표라 유지(의도적으로 다름). 새 사용자 목록은 keyset |
| 1-8 | 리소스마다 소유자 검사를 한 곳에서(원칙 §4-8, B7) | 부분 | workspace 판정은 `PrincipalGuard`(`src/platform/auth/session.guard.ts`)와 각 query의 `workspace_id` 조건. 역할×행동 표 `can()` 같은 한 함수는 없다 | 역할이 둘(고객·운영자)뿐이라 `OperatorGuard`로 충분. 표는 역할이 늘 때(후속) |
| 1-9 | 기능 모듈로 나누고 순환 의존 금지(원칙 §4-9, B 레이아웃) | **미적용** | 모듈 사이 infrastructure 직접 import가 양방향: `account/infrastructure/drizzle/drizzle-operator-customer-reader.ts:4` → entitlement 인프라, `entitlement/infrastructure/drizzle/drizzle-account-pass-store.ts:19-20` → account 인프라. 계층 방향·순환 검사기 없음(서버 검사기는 wire 타입 하나) | 후속 issue: 공유 SQL 조각을 어느 모듈이 소유할지 정한 뒤 검사기. 지금 검사기를 켜면 기존 위반을 예외 목록으로 둬야 해 AGENTS 규칙(예외 ledger 없음)과 부딪친다 |
| 1-10 | 시간·금액·합계는 서버가 정한다(원칙 §4-10, B5) | 적용 | `Temporal.Now`는 `packages/domain/src/time/clock.ts` `systemClock` 하나만(AGENTS 17, `check-semantic-values`), `new Date(`·`Date.now(` in `src/` 0건, 금액은 decimal 타입(AGENTS 15) | — |
| 1-11 | 보강: 출구 하나·끝 상태 하나·보고 하나(원칙 §4 보강) | 부분 | 출구: 필터 하나 + parser 오류 처리 + 미매칭 404가 모두 `problemForStatus`를 쓴다(`src/bootstrap/create-app.ts`). 보고: `RedactingJsonLogger`의 `defect`·`rejection`·`dependencyFailure`. 빈틈은 1-4의 code 덮어쓰기와 B10a의 DB 오류 분류 | P2·P3 |
| 1-12 | 보강: 시간 예산 DB 8s < API 10s < 브라우저 12s | **의도적으로 다름(ADR 충돌) → P5** | `src/platform/database/managed-database.ts` `apiStatementTimeout = seconds(16)`, 주석 "웹 최장 예산보다 조금 길게"(#337). ADR 0084(Accepted) 표와 결정이 "statement_timeout 16초"를 바닥으로 적는다. 웹 예산은 `apps/web/src/api/_transport/request-resilience.ts`(서버 렌더 3초, 무거운 개인 조회 15초, 브라우저 8초·재시도 2번)라 DB 16초가 모두보다 길다. API 요청 전체 시간 제한은 없다 | P5: 대체 ADR 0109 초안(안쪽이 더 짧은 순서). 운영 값 변경은 ADR 승인 뒤 |

## 2. 코드패턴-백엔드 B1–B17(+B10a)

### B1. 계약

| # | 규칙 | 상태 | 증거 | 할 일 |
|---|---|---|---|---|
| B1-1 | 서버·클라가 같은 zod 스키마와 같은 에러 code 사전을 쓴다 | 적용 | 공개 endpoint는 `packages/contracts` operation 하나에서 파생(AGENTS 19, `check-http-operations.mjs`). 오류 code 사전 `problemCodeSchema` | — |
| B1-2 | ID 종류마다 브랜드 타입 | 의도적으로 다름 | `.brand<` in `packages/contracts/src` 0건. 대신 숫자 ID는 bigint 의미 값과 `(source_system, code_scheme, code)` 외부 코드(AGENTS 2·15) | ADR 0042(의미 값 gate)가 같은 목적을 다른 수단으로 지킴 |
| B1-3 | 필터·DB 매핑·출력 검증이 내는 code를 사전에 미리 선언 | 적용 | 필터가 내는 code(`VALIDATION_ERROR`…`INTERNAL_ERROR`)가 모두 `problemCodeSchema`에 있다. 표 밖 상태는 500으로 닫음(`problemForStatus`) | — |
| B1-4 | 금액·시각을 input으로 받지 않는다 | 적용 | 1-10과 같음 | — |
| B1-5 | application·repository에서 같은 스키마로 다시 parse하지 않는다 | 적용 | application은 wire schema import 금지(검사기 `application-imports-wire-type`) | — |
| B1-6 | 에러 status를 계약 항목이 아니라 표 하나에서 정한다 | 적용 | 상태→code 표는 필터의 `definitions` 하나. operation 계약은 응답별 Problem schema만 선언 | — |
| B1-7 | (oRPC v2 `.route()` 없음, `.meta(openapi())`) | 의도적으로 다름 | oRPC를 쓰지 않는다. Nest decorator·OpenAPI·웹 경로를 operation 계약에서 파생(AGENTS 19) | — |

### B2. 컨트롤러

| # | 규칙 | 상태 | 증거 | 할 일 |
|---|---|---|---|---|
| B2-1 | 핸들러 안에 if·트랜잭션·repository 호출 금지 | 부분 | 1-1과 같음. `presentation/` 안 `transaction(` 0건, `sql\`` 0건 | — |
| B2-2 | application에서 `ClsService`·`ConfigService`·`@Inject` 금지 | 적용 | application에 `@nestjs` import 0건(grep `from "@nestjs` in `src/modules/*/application` 0건). 요청 context는 상관 id만(`request-context.middleware.ts` 주석) | — |
| B2-3 | `ValidationPipe`·class-validator를 겹쳐 쓰지 않는다 | 적용 | 0건 | — |

### B3. application 서비스·트랜잭션

| # | 규칙 | 상태 | 증거 | 할 일 |
|---|---|---|---|---|
| B3-1 | 한 유스케이스의 모든 쓰기를 tx 하나에 | 부분 | 1-2와 같음. 사업장 등록 + 운영자 사건(`operator-event-queries.ts`)은 같은 거래(ADR 0089 결정 10) | — |
| B3-2 | 직렬화 실패·교착(40001·40P01)은 tx째 1–2회 재시도 | 미적용 | grep `40001\|40P01` in `src/` 0건. 거래는 read committed이고 교착 사례는 dataplane 쪽(ADR 0084) | P3에서 분류만 둔다(`conflict`). 재시도는 측정된 사례가 없어 넣지 않음 |
| B3-3 | repository 메서드마다 `db.transaction` 금지(savepoint가 되어 조용히 사라지는 쓰기) | 부분 → P4 | adapter 메서드가 `database.transaction`을 연다(1-2). 호출자가 이미 거래 handle을 넘기면 savepoint가 된다. 서버에서 사고는 없었다(사고 c0fef967은 dataplane psycopg) | P4: API 연결에 `idle_in_transaction_session_timeout`, 손으로 여는 거래(`reserve()`·`begin` 문)를 검사기로 막음 |
| B3-4 | tx 커밋 뒤에 잡 send 금지 / tx 안에서 외부 HTTP 금지 | 적용 | 서버는 잡을 보내지 않는다(Argo가 실행, AGENTS 9). 외부 HTTP는 Google 인증뿐이고 거래 밖 | — |
| B3-5 | `new Date()`를 곳곳에서 부르지 않는다 | 적용 | 1-10 | — |
| B3-6 | 앱에 `drizzle-orm`을 따로 깔지 않는다(두 벌) | 부분 | `apps/server/package.json`이 `drizzle-orm`을 직접 의존. 현재 한 벌(lockfile) | 후속 판단 없음 — 지금 문제 없음, 기록만 |

### B4. 멱등 키

| # | 규칙 | 상태 | 증거 | 할 일 |
|---|---|---|---|---|
| B4-1 | 키 행을 업무 tx와 함께, 재생·409·422 | 미적용 | 1-3 | 후속(결제 쓰기 생길 때) |
| B4-2 | 개인정보 응답은 저장하지 않는다 | 해당 없음 | 멱등 저장소 없음 | — |
| B4-3 | 돈 쓰기는 상태 전이 조건을 같이 | 적용 | 이용권 쓰기가 기간 겹침 배제 제약(`drizzle-market-seat-admin-store.ts` exclusion)과 조건부 갱신 | — |

### B5. domain 순수 함수

| # | 규칙 | 상태 | 증거 | 할 일 |
|---|---|---|---|---|
| B5-1 | domain에서 시계·env·repository 금지 | 적용 | `src/modules/*/domain`에서 `@nestjs`·`drizzle-orm`·`postgres`·`../application`·`../infrastructure` import 0건, `process.env`는 `environment.ts` 하나 | 검사기는 없다(grep 결과로만 확인) — 1-9 후속과 함께 |
| B5-2 | float 금액 셈 금지 | 적용 | AGENTS 15, `check-semantic-values.mjs` | — |
| B5-3 | domain은 예외 대신 union 결과 | 적용 | 예: `AccountPassRejectionRecord`, 운영자 자리 명령의 `{ kind: 'rejected' }` | — |

### B6. repository

| # | 규칙 | 상태 | 증거 | 할 일 |
|---|---|---|---|---|
| B6-1 | offset 금지 | 부분 | 1-7 | 유지(운영자 표) |
| B6-2 | 정렬 키에 유일 열 포함 | 적용(표본) | 분석 이력 cursor는 `auction_attempt_id`(유일) | — |
| B6-3 | 반복 조회 금지 | 부분 | 1-6 | 후속 |
| B6-4 | 모든 쿼리를 tenant로 거른다 | 부분 | 고객 경로는 workspace 조건. 공유 공고 read는 테넌트 개념 없음(공고는 공공 자료) | — |

### B7. 인가·가드

| # | 규칙 | 상태 | 증거 | 할 일 |
|---|---|---|---|---|
| B7-1 | 판정 지점을 함수 하나로 | 부분 | 1-8 | — |
| B7-2 | 컨트롤러마다 `@UseGuards` 금지 — 전역 가드 + `@Public()` | **미적용** | `@UseGuards(` 31개 파일, 메서드·클래스마다 붙인다. 전역은 `OriginGuard` 하나(`create-app.ts`). 공개 여부 표는 ADR 0032 §6에 문장으로만 있고 "가드를 빠뜨린 operation"을 잡는 시험·검사기가 없다 | 후속 issue: operation 계약에 접근 수준(public·session·principal·operator)을 싣고 검사기가 decorator와 대조. 계약 꼴을 바꾸는 일이라 이 issue(작은 PR) 밖 |
| B7-3 | tenant id를 input·헤더로 받지 않는다 | 적용 | workspace는 세션의 principal에서(`PrincipalGuard`) | — |
| B7-4 | Actor를 CLS에 숨기지 않는다 | 적용 | `request-context.middleware.ts` 주석·구현(상관 id만) | — |
| B7-5 | 가드 예외도 필터 한 곳이 본문을 정한다 | 적용 | 가드는 Nest 표준 예외만 던지고 필터가 Problem으로 닫는다 | — |
| B7-6 | 인증 저장소 장애를 401로 답하지 않는다(503) | 적용 | `session.guard.ts:52-58`(`AuthDependencyUnavailable` → 503), 주석에 이유 | — |
| B7-7 | 세션 조회 비용(`cookieCache`) | 적용 | `src/platform/auth/auth-instance.ts`의 `cookieCache`(eb `5a086c71`) | — |

### B8. 감사 로그

| # | 규칙 | 상태 | 증거 | 할 일 |
|---|---|---|---|---|
| B8-1 | 업무 쓰기와 같은 tx에 추가만 하는 기록 | 부분 | 운영자 사건 `app.operator_event`가 같은 거래(ADR 0089 결정 10). 이용권 이력 표(`readAccountPassHistories`). 범용 감사 표·DB 권한으로 UPDATE/DELETE 막기는 없다 | 후속(운영자 명령이 늘 때) |
| B8-2 | 실패 기록은 별도 연결·로그 | 적용 | 실패는 로그(`defect`·`rejection`)로만 | — |
| B8-3 | 비밀값을 before/after에 넣지 않는다 | 적용 | `operator-event-queries.ts` 주석: 사용자 글·이름·메일은 싣지 않음 | — |

### B9. outbox 소비자

| # | 규칙 | 상태 | 증거 | 할 일 |
|---|---|---|---|---|
| B9-1~4 | SKIP LOCKED·멱등 소비·재시도 상한·processed 표 | 의도적으로 다름 | 서버에 소비자가 없다. `operator_event`는 15분 감시(Argo, AGENTS 9)가 읽는다. 소비 쪽 규칙은 dataplane·운영 경로(#572·#573) | — |

### B10. 에러 출구

| # | 규칙 | 상태 | 증거 | 할 일 |
|---|---|---|---|---|
| B10-1 | application은 프레임워크를 모르는 오류를 던지고 경계 하나가 바꾼다 | 적용 | typed failure(`ProcurementDependencyUnavailable` 등, `src/modules/procurement/application/failures.ts`) → 컨트롤러가 HTTP 예외 → 필터 | — |
| B10-2 | 출구 다섯을 한 본문 꼴로 닫는다 | 적용 | ① 핸들러 ② 가드 ③ 미매칭 404(`create-app.ts` 끝 미들웨어) ④ parser 400/413(`supportedBodyParserStatus`) 모두 `problemForStatus`. ⑤ `/api/auth/*`만 provider 본문(가이드와 같음) | — |
| B10-3 | 거부도 한 줄: 4xx는 스택 없이, 503은 원인 class, 500은 스택 | 적용 | 필터의 `rejection`·`dependencyFailure`·`defect`(`problem-details.filter.ts`), 완료 interceptor(`request-completion.interceptor.ts`) | — |
| B10-4 | 실패를 2xx로 답하지 않는다 | 부분 | 거절 이유를 화면에 말해야 하는 운영자 명령은 200 `{ kind: 'rejected' }`로 낸다. 이것은 "실패"가 아니라 "명령이 규칙으로 거절됨"이라는 결과다 — 그러나 이렇게 한 까닭이 1-4의 code 덮어쓰기였다 | P2가 덮어쓰기를 드러내 이 우회의 근거를 기록한다 |
| B10-5 | 서버에서 사용자 문구를 만들지 않는다(code만) | 적용 | Problem `title`은 영어 고정 기술 문구, 화면 문구는 web이 소유(`docs/product/ui-words.md`) | — |
| B10-6 | 계약에 없는 code를 던지지 않는다 | **미적용 → P2** | 1-4. 던진 code가 사전에 없거나 그 상태의 code가 아니면 조용히 바뀐다 | P2 검사기 |
| B10-7 | 오류 객체를 통째로 로그에 싣지 않는다 | 적용 | `serializeSafeError`가 class 이름·SQLSTATE 같은 분류 칸만(`logging.module.ts:130`) | — |
| B10-8 | 이미 응답이 나간 뒤 쓰지 않는다 | 미적용(작음) | 필터에 `headersSent` 검사 없음 | P2에 함께 넣는다 |

### B10a. Postgres 오류 매핑

| # | 규칙 | 상태 | 증거 | 할 일 |
|---|---|---|---|---|
| B10a-1 | `cause` 사슬을 따라 SQLSTATE를 찾는다(5단) | 부분 → P3 | `account-sql.ts:43` `isUniqueViolation`(5단), `drizzle-market-seat-admin-store.ts:46` `violatedExclusion` — 같은 일을 두 곳이 따로 한다 | P3: `src/platform/database/postgres-failure.ts` 하나로 |
| B10a-2 | 23505는 아는 제약만 409, 모르는 unique는 500 | **미적용 → P3** | `isUniqueViolation`은 제약 이름을 보지 않는다 — 어떤 unique 위반이든 "동시 초기화 경쟁"으로 다시 시도 | P3: 아는 제약 이름 목록 |
| B10a-3 | **(가이드 세션 결정)** 409 목록에 실제 DB 제약 이름을 쓰고 그 이름이 DB에 있는지 시험 | **미적용 → P3** | `on conflict on constraint bid_display_record_shown_value_key`(`drizzle-bid-display-ledger.ts:51`), `business_eat_observation_content_key`(`drizzle-business-eat-observation-store.ts:28`), `SEAT_OVERLAP_CONSTRAINT`·`CLAIM_CONSTRAINT` — 이름이 DB에 있는지 보는 시험 없음 | P3: 통합 시험이 `pg_constraint`·`pg_indexes`와 대조 |
| B10a-4 | 57014·53300 → 503 | 부분 | adapter가 모든 driver 오류를 typed `…DependencyUnavailable`로 감싸 503이 된다. 감싸지 않은 경로(예: 가드가 아닌 곳의 맨 오류)는 500 | P3: 필터가 감싸지 않은 DB 사용 불가 오류도 503으로 |
| B10a-5 | **(가이드 세션 결정)** 풀 대기 끊김(SQLSTATE 없음)을 문구로 알아봐 503 | **미적용 → P3** | 우리 드라이버는 postgres.js다. 연결 실패는 맨 `Error`에 `code: 'CONNECT_TIMEOUT' \| 'CONNECTION_CLOSED' \| 'CONNECTION_ENDED' \| 'CONNECTION_DESTROYED'`, 문구 `write CONNECT_TIMEOUT host:port`(`postgres@3.4.9/cjs/src/errors.js` `connection()`). **postgres.js는 풀이 차면 질의를 줄 세워 끝없이 기다린다** — `pg`의 `connectionTimeoutMillis` 같은 대기 상한이 없다 | P3: postgres.js 연결 오류 code(문구는 driver 판이 바뀌면 시험이 잡음)를 503으로. 대기 상한 자체는 P5 ADR 초안에서 다룬다 |
| B10a-6 | 40001·40P01·55P03 → 409, 22001 → 422 | 미적용 | 0건 | P3: 분류만(`conflict`·`invalid-value`), 공개 매핑은 필터가 하지 않음 — 측정 사례 없음 |
| B10a-7 | 제약·테이블 이름을 응답 본문에 싣지 않는다 | 적용 | Problem 본문은 고정 5칸 strictObject. `ExclusionInTransaction`의 제약 이름은 로그용 | — |

### B11. env

| # | 규칙 | 상태 | 증거 | 할 일 |
|---|---|---|---|---|
| B11-1 | 기동 때 한 번 검증해 불변 객체 | 적용 | `src/platform/config/environment.ts` `parseEnvironment` → `Object.freeze`, `process.env`는 이 파일 한 줄(`:244`) | — |
| B11-2 | 운영 URL·비밀·DB에 기본값 금지 | 적용 | 운영에서 `CORS_ORIGINS`·`BUILD_SHA` 필수(`:207-212`). 기본값 `http://localhost:3000`·포트 4400은 운영에서 쓰이지 않음 | — |
| B11-3 | 운영에서 localhost·http 거절 | 부분 | `BETTER_AUTH_URL`은 운영 https 강제(`:188`). `CORS_ORIGINS`는 운영에서도 http·localhost를 받는다(`parseOrigins`) | 후속(작음): 운영 CORS origin https 강제. 운영·dev 값은 이미 https(`infra/envs/*/patches/server-secret-env.patch.yaml:23`) |
| B11-4 | 곁기능은 묶음으로 전부 또는 없음 | 적용 | Google 쌍·인증 묶음 미완성은 기동 실패(`parseGoogle`·`parseAuth`) | — |
| B11-5 | 꺼진 곁기능을 기동 로그와 /ready에 드러낸다 | 부분 | 기동 로그 `auth_disabled`(`create-app.ts`). /ready에는 없음 | 유지(/ready 본문은 공개 계약이라 늘리지 않음) |
| B11-6 | 에러 메시지에 값을 넣지 않는다 | 부분 | `CORS origin must contain only scheme and authority: ${origin}` — origin은 비밀이 아니다. `DATABASE_URL` 값은 싣지 않음 | 유지 |
| B11-7 | 업무 정책 숫자는 코드 상수 한 곳 | 부분 | 정책 숫자가 파일마다 흩어짐(`apiStatementTimeout`, 목록 상한 등). 한 곳 `POLICY` 객체는 없음 | 프론트 #570이 "상수 한 곳"을 맡는다. 서버는 의미 타입 상수(`seconds(16)`)가 이유 주석과 함께 그 값을 소유하는 쪽이 낫다고 판단 — 유지 |

### B12. 관리자 명령

| # | 규칙 | 상태 | 증거 | 할 일 |
|---|---|---|---|---|
| B12-1 | 범용 PATCH 대신 이름 있는 명령 | 적용 | 운영자 이용권·자리·번호 연결이 명령 단위 operation(`operator-account-pass.controller.ts`, `operator-market-seat.controller.ts`) | — |
| B12-2 | 플랫폼 관리자는 별도 Actor | 적용 | 운영자 grant(`operator-grant-reader.ts`)가 고객 workspace와 별개 | — |
| B12-3 | 확인 시각을 입력으로 받지 않는다 | 적용 | 1-10 | — |

### B13. 통합 시험

| # | 규칙 | 상태 | 증거 | 할 일 |
|---|---|---|---|---|
| B13-1 | 진짜 Postgres에서 tx·잠금·제약 시험 | 적용 | `src/testing/*.integration.test.ts`(일회용 PostgreSQL container harness) | — |
| B13-2 | 출구 다섯 본문 꼴 시험 | 적용 | `src/testing/operational-http.e2e.test.ts`(parser 400·413, 의존성 503, request id 전파), `src/testing/gate-observability.e2e.test.ts`(가드 거부) | P2·P3 시험 추가 |
| B13-3 | `x-request-id` 왕복(맞는 값 유지, 깨진 값 교체) | 적용 | `src/platform/request-context/request-context.middleware.test.ts`, `operational-http.e2e.test.ts` "수용·생성한 request ID를 … 전파한다" | — |
| B13-4 | statement_timeout → 503 | 적용 | `src/testing/api-statement-timeout.integration.test.ts` | — |
| B13-5 | 운영 로거에 기록 배열 없음 | 적용 | `LoggingModule.create`(production)에는 records 없음(EAT-157, `create-app.ts` 주석) | — |
| B13-6 | truncate 공유 금지, 템플릿 복제 | 부분 | harness가 파일별 container/DB를 쓴다. 템플릿 복제는 아님 | 유지(속도 문제 측정 없음) |

### B14. 마이그레이션

| # | 규칙 | 상태 | 증거 | 할 일 |
|---|---|---|---|---|
| B14-1 | generate 뒤 사람이 고친다, push는 로컬만 | 적용 | AGENTS 10, ADR 0091 | — |
| B14-2 | `lock_timeout`과 재시도 | 적용 | `packages/db/src/lock-retry.ts`(ADR 0091) | — |
| B14-3 | 응답 key는 더하기만, 새 key는 opt-in | 적용 | `include=operator`(eb `679ee8cb`), `check-response-compatibility.mjs` | — |
| B14-4 | 빌드 헤더로 배포 확인 | 적용 | `x-eatbid-build`(`create-app.ts:164`), post-deploy-check(ADR 0086) | — |
| B14-5 | 한 배포에서 열 추가·백필·NOT NULL·삭제를 다 하지 않는다 | 적용 | runbook·ADR 0091 | 경로 D(#573) 소관 |

### B15. 관측

| # | 규칙 | 상태 | 증거 | 할 일 |
|---|---|---|---|---|
| B15-1 | **(가이드 세션 결정)** request id는 가장 앞단 미들웨어에서 정한다 | 적용 | `create-app.ts`에서 Express 첫 `use`가 `createRequestContextMiddleware`(build 헤더·inflight·helmet·CORS·인증 전송·parser보다 앞). 들어온 값은 `^[A-Za-z0-9._:-]{1,128}$`일 때만 쓰고 아니면 UUID, 응답 헤더로 돌려줌. 순서는 `operational-http.e2e.test.ts` "raw pre-parser 삽입점 전에 context와 inflight lease 하나를 mount한다"가 고정 | — |
| B15-2 | id가 실릴 곳: 응답 헤더·에러 본문·로그·감사·잡·서버 간 호출 | 부분 | 헤더·Problem `requestId`·모든 로그 줄은 있음. 운영자 사건 줄에는 없음. 서버 간 호출(Next→Nest) 전파는 웹 몫(#570) | 후속(작음) |
| B15-3 | 로거 redact, 객체 통째 금지 | 적용 | 분류형 필드만 내는 `RedactingJsonLogger`(허용 칸 방식이라 redact 목록이 필요 없다) | — |
| B15-4 | 운영 로거가 줄을 쌓지 않는다 | 적용 | B13-5 | — |
| B15-5 | 서버 Sentry(기본값 끄기, init 실패해도 기동) | 의도적으로 다름 | Sentry·OTel 0건. 로그 + 경보(#346·#388)가 관측 바닥 | 도입은 D(#573) 결정 |
| B15-6 | 프로브를 완료 로그에서 뺀다 | 적용 여부 미확인 | 완료 로그가 probe를 거르는지 코드에서 못 찾음 | 기록만 |

### B16. DB 연결·시간 예산

| # | 규칙 | 상태 | 증거 | 할 일 |
|---|---|---|---|---|
| B16-1 | 역할(ALTER ROLE)·`SET LOCAL`로 시간 제한, 연결 옵션 금지(풀러 뒤에서 무시) | 의도적으로 다름 | 연결 시작 매개변수 `statement_timeout`(`managed-database.ts:31`). 풀러(PgBouncer) 없이 CNPG 직결(infra에 `Pooler` 0건)이라 시작 매개변수가 먹는다 — 시험이 `show statement_timeout = 16s`로 확인 | 풀러를 들이면 역할 설정으로 옮긴다(P5 ADR에 적음) |
| B16-2 | `lock_timeout` < `statement_timeout`, `idle_in_transaction_session_timeout` | **미적용 → P4** | API 연결에 둘 다 없다(grep 0건, 시험 연결만 `lock_timeout: 2_000`) | P4 |
| B16-3 | 풀 대기 상한(`connectionTimeoutMillis`) | **미적용** | postgres.js에 대기 상한 옵션이 없다(B10a-5). `max: 10` 고정, `connect_timeout` 기본 30초는 "새 연결 맺기" 상한일 뿐 | P5 ADR 초안에 대기 상한 방법(요청 시간 예산) |
| B16-4 | 풀 크기 식 | 부분 | `max: 10` 하드코딩, 식은 문서 없음 | P5 ADR 초안에 식을 적음 |
| B16-5 | `application_name` | 적용 | `eatbid-api` | — |
| B16-6 | 풀은 DI 안에서 하나, 종료 주인 하나 | 적용 | `ManagedDatabase` 하나, 인증도 같은 풀(`createAuthDatabaseBinding`), `onApplicationShutdown`에서 `end()` | — |
| B16-7 | `pool.on('error')` | 해당 없음 | postgres.js는 유휴 연결 오류를 프로세스 오류로 올리지 않는다 | — |

### B17. 수명

| # | 규칙 | 상태 | 증거 | 할 일 |
|---|---|---|---|---|
| B17-1 | 종료 순서: ready 503 → LB 대기 → HTTP 닫기 → 잡 정지 → flush → 풀 | 부분 | `shutdown-coordinator.ts`: ready false → listener close → inflight drain(상한) → 강제 → `app.close()`(풀 종료). LB 반영 대기(sleep)는 앱에 없다 | preStop 대기는 infra(#573) 소관 — 확인 요청 |
| B17-2 | live는 프로세스만, ready는 DB까지 | 적용 | `health.controller.ts`: live 고정 200, ready는 readiness 상태 + `database-readiness.ts` | — |
| B17-3 | ready에 외부 의존성(Redis·외부 API) 금지 | 적용 | DB 권한 점검만 | — |
| B17-4 | `onModuleDestroy`에서 풀 닫기 금지 | 적용 | `onApplicationShutdown` | — |
| B17-5 | 잡 마지막 성공 시각 감시 | 의도적으로 다름 | 서버에 잡 없음. 수집 신선도 경보는 dataplane·운영(#572·#573) | — |

## 3. 가이드 세션이 정한 세 가지

| 결정 | 상태 | 증거 | 할 일 |
|---|---|---|---|
| 409로 바꿀 unique 제약 목록에 실제 DB 제약 이름, 그 이름이 DB에 있는지 시험 | 미적용 | B10a-2·3 | P3 |
| 풀 대기 끊김은 에러 문구로 알아봐 503 | 미적용 | B10a-5. postgres.js에는 "풀 대기 끊김" 오류가 아예 없다(끝없이 기다림). 연결 실패 오류는 `code`가 있어 문구보다 code로 안다 | P3(연결 실패 → 503), P5(대기 상한) |
| request id는 가장 앞단 미들웨어에서 | 적용 | B15-1 | — |

## 4. 이미 아는 함정 둘

| 함정 | 상태 | 증거 | 할 일 |
|---|---|---|---|
| Problem code 덮어쓰기(메모 2026-11-05 EAT-372) | 미적용(덮어쓰기 그대로) | 1-4. 덮어써지는 code 넷, 시험·검사기 없음 | P2 |
| 읽기 transaction이 남아 조용히 롤백(2026-09-17, c0fef967) | 서버는 부분 | 사고는 dataplane psycopg(autocommit 꺼짐). 서버 postgres.js는 `begin` 밖 질의가 autocommit이라 같은 꼴은 나기 어렵다. 다만 ① 손으로 `begin`을 보내거나 `reserve()`로 연결을 쥐면 같은 꼴이 되고 ② 바깥 거래 안에서 adapter가 다시 `transaction`을 열면 savepoint가 된다. 지키는 것이 없다 | P4: 검사기 + `idle_in_transaction_session_timeout`. dataplane 쪽은 #572 |

## 5. backend-wiring-pains 26건 대응

| # | 문제 | 서버 상태 | 대응 줄 |
|---|---|---|---|
| 1 | 에러 출구 여럿 | 적용 | B10-2 |
| 2 | 가드 거부·503 원인 로그 0줄 | 적용(eb `ae8208c2`로 고침) | B10-3 |
| 3 | 출력 검증 fail-closed | 부분 | `response-schema.interceptor.ts`가 계약 위반을 500으로 닫는다(의도: 유출 방지). 값은 조립 단계에서 접는다(eb `3d5d8d46`·`120628b1` 뒤) — 유지 |
| 4 | 실패를 200으로 | 부분 | B10-4 |
| 5 | 입력 상한 없는 공개 endpoint | 적용 | 계약 schema 상한, `payloadLimit`, 공개 화면 없음(ADR 0032 §12) |
| 6 | request id 늦게 | 적용 | B15-1 |
| 7 | 로거 메모리 누수·객체 통째 | 적용 | B13-5, B10-7 |
| 8 | Sentry 숨은 기본값 | 해당 없음 | B15-5 |
| 9 | env 기본값이 빠짐을 숨김 | 부분 | B11-2·3 |
| 10 | 곁가지 설정 | 적용 | B11-4 |
| 11 | 세션 조회 비용 | 적용 | B7-7 |
| 12 | 쿠키·헤더 배선 | 웹 몫 | #570 |
| 13 | CORS와 확장 | 적용 | `parseOrigins`, `webOrigins` |
| 14 | 풀 크기 여섯 번 | 해당 없음(상주 서버) | B16-4 |
| 15 | statement_timeout 없음 | 적용(16초) / 순서는 P5 | B16, 1-12 |
| 16 | 암묵 거래로 조용한 롤백 | 서버 부분 | 4절, P4 |
| 17 | 교착·재시도 없음 | dataplane 몫 | ADR 0084, #572 |
| 18 | 시간 제한이 취소가 아님 | 부분 | statement_timeout이 DB 질의를 끊는다. 클라가 떠난 요청을 멈추는 배선은 없음 — P5 ADR 초안 |
| 19 | 재시도 분류 | dataplane 몫 | #572 |
| 20 | 잡이 안 돌았음 | 운영 몫 | #573 |
| 21 | 헬스가 외부 의존성 | 적용 | B17-3 |
| 22 | 종료 순서 | 적용(LB 대기만 infra) | B17-1 |
| 23 | DI 밖 풀 | 적용 | B16-6 |
| 24 | 배포 중 버전 섞임 | 적용 | B14-3·4 |
| 25 | 마이그레이션 순서 충돌 | 운영 몫 | #573 |
| 26 | 레이트리밋을 외부 저장소에 | 해당 없음 | 앱 레이트리밋 없음(Cloudflare) |

## 6. 그 밖의 읽은 문서

- `patterns-backend.md`: `코드패턴-백엔드.md`의 12-09 판(B1–B14)이다. 규칙은 2절 B1–B14 줄에 모두 들어 있고, 12-10 판이 고친 곳(B10 필터 정정, B10a·B15–B17 추가)만 다르다. 따로 줄을 두지 않는다.
- `구축기-eat-bid.md`·`원천-목록.md`: 우리 저장소의 역사와 출처 목록이다. 규칙을 새로 내지 않아 대조할 줄이 없다. 원천 목록의 Postgres 오류표·runtime-config-client는 P3·P4·P5의 근거로 인용한다.

## 7. 이 issue의 PR

| PR | 내용 | 막는 검사기·시험 |
|---|---|---|
| P1 | 이 장부 | — |
| P2 | Problem code 덮어쓰기를 드러내고 막는다. 덮어써지던 code 넷을 실제로 나가는 code로 바로잡는다(응답은 그대로). 필터에 `headersSent` 검사 | `check-server-boundaries`의 새 규칙 `problem-code-dropped` |
| P3 | Postgres 오류 분류를 한 곳으로. 아는 제약 이름 목록, 연결 실패 → 503, 감싸지 않은 DB 사용 불가 오류도 503 | 새 규칙 `sqlstate-outside-classifier`, 통합 시험(제약 이름이 DB에 있는가) |
| P4 | API 연결에 `idle_in_transaction_session_timeout`·`lock_timeout`, 손으로 여는 거래 금지 | 새 규칙 `manual-transaction`, 통합 시험(`show`) |
| P5 | 대체 ADR 0109 초안 — API 시간 예산 순서(DB < API < 웹)와 풀 대기 상한 | ADR이 Accepted 되면 구현 |
