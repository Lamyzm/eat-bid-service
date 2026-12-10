---
id: GUIDE-AUDIT-A2-FRONTEND-WIRING
status: active
canonical_for: guide-audit-frontend-wiring-ledger
last_reviewed: 2026-12-10
review_trigger: web-transport-query-policy-form-url-or-time-constant-change
---

# 가이드 대조 A2 — 프론트 배선 장부

- issue: #570. 범위는 이 issue 본문이 정한다.
- 대조 대상: `research_notes/새 프로젝트 구조 회고/guide/`의 네 문서와 상위 폴더의 세 노트, 그리고 보고서 하나다.
  - 네 문서: 코드패턴-프론트 0절·P1~P15, 템플릿 §2-6, 규칙-처음부터 R1~R46, 원천-목록 배선 12
  - 세 노트: `frontend-wiring-pains.md`·`ui-states-messages.md`·`placement-rules.md`
  - 보고서: `reports/프론트 백엔드 초기 배선.md`(F1~F11)
- 증거 시점: 2026-12-10 `origin/main` `d21f89c4`. 증거는 `apps/web/src`에 grep을 돌린 결과다. 시험(`*.test.*`·`*.spec.*`)과 `__fixtures__`는 셈에서 뺐다. 줄 번호는 그 커밋 기준이다.
- 상태는 넷 중 하나다.
  - **적용**: 규칙이 코드에 있고 검사기가 지킨다.
  - **부분**: 코드에는 있지만 검사기가 없거나 빈틈이 있다.
  - **미적용**
  - **의도적으로 다름**: Accepted ADR이나 저장소 규칙이 다르게 정했다.
- 맡는 경로는 `apps/web`의 api·routing·shared/lib·shared/ui/notify, 그리고 폼과 상태 메시지다.
  - 셸·레이아웃·메타·폭은 A1(#569)이 맡는다. 이 장부에는 상태만 적고 할 일은 A1에 넘긴다.
  - DB·API 시간 제한은 B(#571)가 맡는다.

## 0. 사장님이 든 예 (2026-12-10)

| 규칙 | 상태 | 증거 | 할 일 |
|---|---|---|---|
| 폼은 무조건 react-hook-form, 검증은 무조건 Zod | **미적용** | `<form>` 6곳이 모두 손 상태다(5곳은 파일 안 `useState`, `setting-pane.tsx`는 부모 pane이 상태를 쥔다): `customer-name.tsx`·`pass-form.tsx`·`setting-pane.tsx`·`email-login-form.tsx`·`business-location-form.tsx`·`business-register-form.tsx`. `useForm`·`useAppForm`은 0곳, `react-hook-form`은 0건이다. TanStack Form `1.33.5`는 의존성(`package.json`)과 고정 검사(`check-web-runtime.mjs:12`)에만 있고 import하는 곳이 0곳이다. 폼 검증은 화면마다 손 조건(`phone-pane.tsx:65` `setError(INVALID_TEXT)`)이고, `maxLength={100}` 같은 숫자 5곳은 계약 상한을 부르지 않는다 | ADR 0023의 "command draft는 TanStack Form"(91행)과 부딪친다. 가이드 P8도 TanStack Form이다. 사장님 지시가 우선이므로 **ADR 0108**(0023의 폼 줄 대체)을 쓰고, RHF+`zodResolver` 입구 하나에 6곳을 옮긴다. 검사기 `form-entry`는 `<form>` 쓰는 파일이 입구를 거치는지 보고, 직접 `react-hook-form` import는 입구에서만 허용한다 |
| 모든 URL은 한 곳 | **적용(#616)** | **화면 경로**: `routing/`에 builder 셋(`admin.ts`·`floor.ts`·`school.ts`)이 있다. 손으로 이은 query 경로도 있다: `month-table.tsx:45` `` `/today?month=${…}` ``, `score-band.tsx:106` `` `/review?business=${…}` ``. 정적 `href='/…'`는 8곳(typed route가 검사함). **API 경로**: contracts operation 하나가 소유한다(AGENTS 19, `lint:endpoints`로 적용). **외부 URL**: 셋이 흩어져 있다 — `chart-colors.ts:99,103` 지도 타일 2개, `site-url.ts:5` 기본 사이트 주소, `_dispatch.ts:43` problem type 기본. **API origin**: `api-origin.ts:29` 개발 기본값 | 전체 ROUTES mirror는 web AGENTS가 금지한다(의도적으로 다름, 유지). 대신 **동적·query 화면 경로는 전부 `routing/` builder로** 조인다: 템플릿 문자열로 `/`로 시작하는 href·`router.push`·`redirect`를 쓰면 검사기 `route-hand-join`이 막는다. **#616 적용**:<br>- 공고 상세 주소는 `routing/auction.ts`의 `buildAuctionRoute`가 만든다(공고 줄 셋·로그인 복귀).<br>- 바깥 주소는 `shared/lib/external-urls.ts`에 둔다(운영 도메인·Problem type 이름). 개발용 API origin만 `api/_transport/api-origin.ts`가 갖는다. `next.config.ts`가 읽는 import 그래프라 Next 설정 변환이 `@/` 별칭을 잘못 풀기 때문이다. 부르는 곳 0곳이던 지도 타일은 지웠다.<br>- `route-hand-join`은 **바뀐 파일에서만** 판정한다. 남은 두 곳(`month-table.tsx`·`score-band.tsx`)은 걷을 화면의 `.tsx`라 손대는 순간 잡힌다.<br>- `external-url-literal`은 `src` 아래 production 전 파일을 판정한다(위반 0). 자산 경로·XML 이름공간·`schema.org` 어휘는 뺐다.<br>- 주소 자리: 다른 화면으로 가는 주소(query 포함)는 `routing/`, 화면 안 검색 query는 segment `_utils/*-search.ts`, `routing`을 못 부르는 층은 href를 인자로 받는다(web AGENTS) |
| 시간 같은 상수는 한 곳 | **적용(#608)** | 정책 시간은 네 파일에 흩어져 있다. (1) `query-client.ts:30` staleTime 60s (2) `api/operator/queries.ts:35` `5 * 60_000` (3) `request-resilience.ts` 3·3·15·8초 (4) `read-cache-life.ts` 300·900·3600초. (3)·(4)는 까닭 주석이 있다. 렌더 시간(`motion-duration-literal`)은 이미 검사기가 막는다 | `shared/lib/time-policy.ts` 하나에 요청·캐시 시간을 모으고 까닭을 단다. 검사기 `time-literal`은 `staleTime`·`gcTime`·`refetchInterval`·`timeout`·`retryDelay`·`setTimeout`에 숫자 리터럴이 들어가면 그 파일 밖에서 막는다. AGENTS 15·17(시간은 Temporal과 주입 Clock)은 날짜에 대한 규칙이라 경과 시간 상수와 부딪치지 않는다. 경과 시간은 `ElapsedMilliseconds` 브랜드를 쓴다 |
| 토스트를 언제·어떻게 | **부분** | 입구는 `notify.ts` 하나다. sonner import는 두 파일뿐이고 architecture:check가 지킨다 — 적용. 그러나 전역 `QueryCache.onError` 토스트가 opt-in(`errorPresentation==='toast'`, `query-client.ts:44`)인데 그 meta를 주는 쿼리가 0곳이라 죽은 코드다(가이드 frontend-wiring-pains #6이 짚은 eb 사례 그대로). 문장도 늘 `'처리하지 못했어요.'`(`query-client.ts:82`) 하나다. 뮤테이션 `onError`가 직접 토스트를 띄우는 곳이 5곳이고 `notifyFailure` 직접 호출은 파일 10개에 11줄이다(문장은 모두 화면 리터럴). 그중 폼 실패(`customer-name.tsx:43`)도 토스트다(P8 "폼 실패는 칸 아래·바닥 줄"과 다름) | **#597에서 정함(가이드와 의도적으로 다름)**:<br>- 읽기 실패에는 전역 토스트가 없다. 화면 훅 7곳이 이미 실패를 제자리에서 그리고 있어, 가이드 0-(c)의 "배경 refetch 실패는 토스트"를 켜면 같은 실패가 두 번 보였다(사용 흐름 리뷰).<br>- 전역 onError는 보고만 하고, 401·Abort는 보고도 하지 않는다. 죽은 opt-in meta는 지웠다.<br>- 쓰기 실패는 누른 자리가 말한다.<br><br>**남은 것**:<br>- 실패 토스트를 자동으로 닫지 않는 일(§7)은 #608에서 넣었다가 되돌렸다. 뒤에 성공해도 실패 토스트가 남고, 닫기 단추가 영문 이름·20px였다. 성공 시 닫기와 A1(#569)의 닫기 단추 접근성이 같이 들어올 때 다시 넣는다.<br>- 직접 호출 11줄의 문장은 사전 키로 옮긴다.<br>- 폼은 RHF 입구의 바닥 줄로 옮긴다.<br>- 셸 안 위치는 A1(#569, `bottom-center`)이 정한다. |
| 요청 시간 예산 DB 8s < API 10s < 브라우저 12s | **미적용(순서가 거꾸로)** | DB `statement_timeout` 16s(`apps/server/src/platform/database/managed-database.ts:20`)가 웹 최장 15s(`privateServerHeavyRead`)보다 길다. API 요청 시간 제한은 0건이고, 브라우저는 8s다 | **#597**:<br>- 브라우저는 12s, 보통 서버 렌더는 3s로 맞췄다.<br>- 무거운 서버 렌더는 15s를 **유지**한다. DB 16s보다 먼저 끊으면 DB 계산이 계속 돌아 다시 누른 계산이 쌓인다(2026-12-08 풀 고갈).<br>- 같은 까닭으로 시간 초과 재시도는 0이다.<br><br>**남은 것**: B(#571)가 DB 8s·API 10s를 넣는 배포에서 다음을 함께 바꾼다.<br>- 무거운 조회 12s<br>- 시간 초과 재시도 1<br>- 시험 "모든 예산 ≤ 브라우저" |

## 1. 공통 배선 (코드패턴-프론트 0절, 템플릿 §2-6, 보고서 F1~F11)

| 규칙 | 출처 | 상태 | 증거 | 할 일 |
|---|---|---|---|---|
| 출구 하나 — 맨 `fetch`·ky·axios 금지 | 0-(a), F1, R46 | **적용** | `fetch(`는 `api/_transport` 4곳뿐이고 검사기 `raw-fetch`(`policy.mjs`)가 지킨다 | — |
| ky를 다시 들이지 않는다 | 0-(a) | **의도적으로 다름** | `request-resilience.ts:5`가 ky `2.1.0` 고정으로 재시도와 시간 제한을 얹는다. 본문 소비 함정은 `throwHttpErrors:false`로 피했다(주석). 우리는 oRPC가 아니라 Problem Details 계약이다(ADR 0032·0045) | 재시도를 TanStack 한 층으로 옮기는 PR에서 브라우저 경로의 ky 재시도는 0으로 둔다. 서버 렌더(RSC)에는 TanStack이 없으므로 그 경로의 ky 재시도가 유일한 한 층이다. ky를 걷어 내는 일은 따로 판단한다 |
| 재시도는 TanStack 한 층: 4xx 0, 429는 Retry-After, Abort 0, 시간 초과 1, 뮤테이션 0 | 0절 `shouldRetry`, F2, §7 | **미적용** | QueryClient에 `retry`가 없어 TanStack 기본값(3회, 4xx도 재시도)이고, 브라우저 transport가 2회 더 재시도한다(`browser-request.ts:12`가 `browserRead`를 고르고, 값 `retryLimit: 2`·8s는 `request-resilience.ts:53`). 408·429·5xx면 한 번 읽는 데 최대 (1+3)×(1+2)=12번이다(ky 층은 그 status만, TanStack 층은 모든 오류를 재시도). 코드에 Retry-After 처리는 없고, ky의 `afterStatusCodes`(`request-resilience.ts:122-126`)가 429의 Retry-After를 따른다. TanStack 층은 429를 가르지 않는다. 뮤테이션 `retry` 기본값은 0이라 맞다. 예외 하나: `account/queries.ts:134`의 손 retry | **#597 적용**:<br>- 정책 파일은 `shared/lib/request-failure.ts`다(`shouldRetryRead`·`retryDelayMilliseconds`).<br>- 재시도: 상류 장애·429·끊김은 2회, 시간 초과는 0회, 4xx·계약 불일치·맨 `TypeError`는 0회.<br>- 브라우저 transport 재시도는 0이다.<br>- 검사기 `query-policy-owner`가 화면에서 정책 열쇠를 막는다. 펼친 옵션·`fetchQuery`·defaults 호출까지 본다.<br>- `account/queries.ts`의 손 retry는 공용 정책에 엮었다.<br><br>**Retry-After**: Problem 응답이 싣지 않아 429도 지수 대기를 쓴다. ky 층의 `afterStatusCodes`는 서버 렌더 경로에 남는다. |
| 시간 제한 = 취소, `AbortSignal.any` | 0절 rpc.ts, F3, R1 | **적용** | ky가 `timeout`·`totalTimeout`을 걸고 호출자 signal을 묶는다(`request-resilience.ts:118-136`). 쿼리 `signal`은 queryFn에서 넘긴다(`account/queries.ts:132`) | 값만 12s로 고친다(위 0절) |
| 전역 `QueryCache.onError` 기본 켬, 토스트는 배경 실패·연결만 | 0-(c), F6 | **의도적으로 다름(#597)** | 전역 onError는 보고만 하고 토스트는 없다. 화면 훅이 실패를 제자리에서 그리므로 토스트는 중복이다(위 0절) | 후속: 값이 있어도 `isError`를 먼저 보고 표를 실패 칸으로 통째로 바꾸는 훅 5곳(`use-area-catalog`, `use-business-areas`, `use-firm-search`, `setup-screen`, `account-hub`)은 "값 유지 + 작은 표시"로 바꿀 후보다(장부에만) |
| `getQueryClient()` — 서버는 매번, 브라우저는 하나 | 0-(c), F11 | **적용** | `createQueryClientResolver`(`query-client.ts:70`)와 시험 `query-policy.test.ts` | — |
| `Register`로 meta 타입 고정, `defaultError: unknown` | 0-(c) | **부분** | `types/tanstack-query.d.ts:5`에 `Register`가 있다 | 새 meta 꼴(`silent`·`toast`)로 고친다 |
| Providers 하나에 손으로 중첩 | 0-(d), F11 | **적용** | `app-providers.tsx` 하나, 순서 주석 있음 | 놓는 자리는 A1 |
| 401 판정 함수 하나·처리기 하나·쓰는 중엔 이동하지 않음 | 0-(b), F9, R4 | **부분** | 브라우저 401 판정은 account 리소스 한 곳(`account-resource-error.ts:112` `status === 401`)뿐이고, operator·analysis 등 다른 리소스는 401을 따로 가르지 않는다(그 밖에 `auth-client.ts:84`가 로그인 자격 오류만 값으로 돌린다). 서버 게이트는 `(workspace)/layout.tsx:38`·`(admin)/layout.tsx:24`에서 `redirect(loginRouteWithReturn)`(R4 서버 쪽 적용), proxy는 쿠키 유무만 본다(`proxy.ts:87`). 브라우저 쿼리 401은 화면이 그린다. 이동하는 처리기는 없다 | 다음 단계로 미룬다. 브라우저 401을 처리기 하나로 모으는 일은 계정 세션(`use-account-session.ts`) 수명과 엮여 작은 PR 하나로 따로 낸다 |
| `next`·redirect 값은 같은 사이트 경로만 | 0-(b) `safeNext`, R4 | **적용** | `shell/auth/return-path.ts`와 시험 `return-path.test.ts` | — |
| `report()` 하나 + 표본표 + `beforeSend` + `unhandledrejection` 한 곳 | 0-(e), F7 | **부분** | 보고는 `query-client.ts:86` 동적 `captureException`과 `global-error.tsx:48` 둘이다. `beforeSend` 0건, `unhandledrejection` 0건, 표본표 없음. Abort만 거른다(`query-client.ts:42`) | 정책 PR에서 `report()`를 `shared/lib/report.ts` 하나로 모은다. 거름은 Abort·401(0)이고 나머지는 보낸다. 표본표·`beforeSend`는 Sentry 설정 파일(A1·D 경계)이라 장부에만 남기고 D(#573)와 맞춘다 |
| 실패를 값으로 바꾸는 곳은 `settle(promise, where)` 하나, 맨 `.catch(() => null)` 금지 | 0절·F8·R46 | **미적용** | 맨 `.catch(() => null)` 5곳: `load-firm-review.ts:46`, `review/page.tsx:42`, `present-check.ts:68,87`, `work/page.tsx:39`. 그리고 `query-client.ts:88` `.catch(() => undefined)`. `load-auction-detail.ts:91`에는 화면 전용 `settle`이 따로 있다 | `shared/lib/settle.ts`(보고 + null)를 두고 6곳과 화면 전용 `settle`을 옮긴다. 검사기 `bare-catch-null`로 막는다 |
| 응답 검증 — 서버 output, 클라는 경계에서 | 0-(f), F4 | **의도적으로 다름** | Web은 operation 계약으로 `unknown` 응답을 parse한다(AGENTS web "raw fetch와 Response body decode는 `api/_transport`만", 검사기 `unchecked-response-*`·`manual-api-response`). 가이드의 "클라 검증 끔"은 oRPC 전제다 | 유지. ADR 0018·0045 계약 방식 |
| 버전 섞임 — 출력은 더하기만, `strictObject` 금지, 빌드 id 헤더 | 0-(f), F5 | **의도적으로 다름(부분)** | 응답 schema는 `strictObject`다(contracts/api 426건). 새 key는 opt-in query로만 싣는다(eb `679ee8cb`, 메모리 기록). 검사기 `check-response-compatibility.mjs`가 있다. `x-app-version` 헤더는 0건이다 | strict 유지는 contracts(B) 판단이다. 빌드 id 헤더는 D(#573)·B와 맞춘다. 장부에만 남긴다 |

## 2. 화면 코드 패턴 (P1~P15)

| 규칙 | 상태 | 증거 | 할 일 |
|---|---|---|---|
| P1 page 얇게 + `load-*.ts` 로더 | **적용** | 화면마다 `load-*.ts`, 검사기 `kind-folder`(ADR 0075) | — |
| P2 `queryOptions` 팩토리, 열쇠는 리소스 한 곳 | **적용** | `api/<resource>/queries.ts`(AGENTS web) | — |
| P3 흐름 훅, 반환값 10개 이하 | **부분** | hooks 폴더 규칙은 검사기가 본다. 반환 개수 검사는 없다 | 장부에만. 기계 검사는 비용 대비 낮다 |
| P4 utils 순수 + 시험 | **적용** | `feature-lib-react` 검사기 | — |
| P5 boolean props 대신 변형 | **부분** | 문장 규칙(`eatbid-component-design` skill) | — |
| P6 StateBlock + toState + 같은 Frame 뼈대 | **적용** | web AGENTS "화면 상태" 표, `EmptyState`·`ReadFailure`, 검사기 `page-container-loading-state`·`route-loading-boundary` | — |
| P7 서버 code → 클라 사전 문구 | **적용** | `@eatbid/state-words` 사전, `copy:lint` | 폼 바닥 줄도 사전에서 부르게 한다(폼 PR) |
| P8 폼 입구 하나 + 계약 schema `pick` + 제출 중에만 잠금 + 멱등 키 | **미적용** | 위 0절. 멱등 키는 0건 | 폼 PR. 멱등 키는 서버가 받는 계약이 생길 때 붙인다(B 몫), 장부에만 |
| P9 FormDialog(이름 있는 창) | **부분** | `shared/ui/dialog.tsx`를 화면이 손으로 조립한다(`area-dialog.tsx`·`terminate-dialog.tsx`) | 폼 PR이 창 안 폼도 같은 입구로 옮긴다. 이름 있는 창은 장부에만 |
| P10 낙관적 업데이트 + 롤백 | **해당 없음** | 낙관 갱신 0곳(`onMutate` 0건) | — |
| P11 URL 검색 상태 nuqs | **적용** | `nuqs` import 14개 파일, web AGENTS "기존 nuqs parser 재사용" | — |
| P12 화면마다 `error.tsx` | **부분** | `page.tsx` 15개, `error.tsx` 13개. 검사기 없음 | A1 몫(route 틀). 댓글로 넘긴다 |
| P13 god component 쪼개기 | **적용** | `source-file-size` 300줄 검사기 + waiver | — |
| P14 브랜드 타입 ID·Won | **적용** | ADR 0018, `id-number-conversion` 검사기 | — |
| P15 Effect·`useDeferredValue`는 렌더만, 검색은 디바운스+취소 | **미적용** | 검색 두 곳이 `useDeferredValue`를 쓴다(`use-firm-search.ts:30`, `use-customer-list.ts:36`). 가이드 R2·P15-d 정정에 따르면 요청은 글자마다 나간다. 이유 주석(`use-firm-search.ts:4`)에는 "타이머 값이 client bundle에 ElapsedMilliseconds로 못 들어간다"고 적혀 있다 | 시간 정책 PR에서 `useDebouncedValue`(시간은 정책 파일 값)를 `shared/lib`에 두고 두 곳을 옮긴다. 취소는 쿼리 열쇠가 바뀌면 TanStack이 한다 |

## 3. 처음부터 넣는 규칙 R1~R46

| R | 규칙 | 상태 | 증거 | 할 일 |
|---|---|---|---|---|
| R1 | 외부 호출 시간 제한 | **부분** | 위 1절. 값이 8s | 시간 예산 PR |
| R2 | 검색 = 디바운스 + 취소 | **미적용** | 위 P15 | 시간 정책 PR |
| R3 | 쿼리·뮤테이션 오류는 QueryClient 한 번 | **적용(#597, 토스트는 다름)** | 보고는 QueryClient 한 곳. 토스트는 위 0절 결정대로 없음 | — |
| R4 | 401 → `/login?redirect=` | **부분** | 서버 게이트는 적용, 브라우저는 처리기 없음(위 1절) | 따로 PR(1절) |
| R5 | 브라우저 저장소 래퍼 하나 | **적용(쓸 곳 없음)** | `localStorage`는 `layout.tsx:22` 테마 인라인 스크립트 하나(next-themes 키). 화면 직접 사용 0곳 | 검사기 `browser-storage`로 새 직접 사용을 막는다(그 한 곳만 허용) |
| R6 | 독립 쓰기 묶음은 `allSettled` | **해당 없음** | 여러 쓰기를 묶는 곳 0. `Promise.all` 13곳은 읽기다 | — |
| R7 | SDK 초기화 한 곳·분석 이벤트 래퍼 | **부분** | Sentry 초기화는 `instrumentation*.ts`. 분석 SDK 0개 | D·A1과 경계, 장부에만 |
| R8 | `dangerouslySetInnerHTML`은 래퍼 하나 | **부분** | `layout.tsx:55` 테마 스크립트 1곳(A1 경로). 검사기 없음 | `react/no-danger`를 oxlint에 켜고 그 한 줄만 주석으로 허용한다(요청 정책 PR과 함께) |
| R9 | 식별자 칸 NFC | **미적용** | `normalize(` 0건. 이메일(`email-login-form.tsx`)·업체 검색어(`firm-bar.tsx`)·고객 이름 | 폼 PR에서 폼 schema에 `.transform(s => s.normalize('NFC'))`를 둔다. 계약 쪽 정본은 B(contracts)에 남긴다 |
| R10 | 글자 수는 grapheme | **미적용** | `Segmenter` 0건. `maxLength` 숫자 5곳 | 폼 PR: 길이 검사는 schema에서, 숫자는 계약 상한을 부른다(검사기 `max-length-literal`) |
| R11 | 원본 schema에 `.partial()` 금지 | **적용(쓸 곳 없음)** | `.partial(` 0건 | — |
| R12 | 입력 `name` 유지 + `autocomplete` | **부분** | `autoComplete` 12곳(이메일·비밀번호·전화 올바름). 칸 `name`은 폼마다 다르다 | 폼 PR의 입구가 `name`을 schema 열쇠에서 짓는다 |
| R13 | 운영에 `.map` 노출 금지 | **부분** | `next.config.ts:76` Sentry 업로드. 업로드 뒤 삭제 옵션은 없다 | D(#573) 몫, 장부에만 |
| R14 | `no-eval`·`no-new-func` | **적용** | oxlint `correctness` 범주, 0건 | — |
| R15 | Tailwind 클래스 문자열 조립 금지 | **적용(쓸 곳 없음)** | 0건. 검사기 없음 | A1 몫(스타일) |
| R16 | class에 `ad`·`banner` 낱말 금지 | **적용(쓸 곳 없음)** | 0건 | A1 몫 |
| R17 | `console` 금지 | **부분** | 0건. oxlint는 `warn`·`error`를 허용한다(`.oxlintrc.json` `no-console`) | `report()`로 모은 뒤 `no-console`을 error로 올린다(요청 정책 PR) |
| R18 | 아이콘 버튼 label | **적용** | `jsx-a11y/control-has-associated-label` error | — |
| R19 | `suppressHydrationWarning` 금지(html 하나 예외) | **적용** | `layout.tsx:53` html 하나 | A1 |
| R20 | `<html lang="ko">`·확대 금지 금지 | **적용** | `layout.tsx:53`, user-scalable 0건 | A1 |
| R21 | 무거운 부품 지연 로드 | **부분** | `next/dynamic` 1곳(devtools). echarts·leaflet 직접 | A1(성능) |
| R22 | 긴 작업 양보 | **해당 없음** | 큰 클릭 핸들러 없음 | — |
| R23 | 이미지 부품 하나 | **적용** | `next/image`는 `state-art.tsx` 1곳 | A1 |
| R24 | 폰트 자기 도메인 | **적용** | `layout.tsx` `pretendard`(next/font/local) | A1 |
| R25 | 패키지 `sideEffects:false` | **미적용** | `packages/*/package.json` 0건 | B·D 경계(패키지), 장부에만 |
| R26 | `<Link prefetch>` 정함 | **미적용** | `prefetch=` 0건 | A1(셸 링크)·목록 행은 화면 몫. 장부에만 |
| R27 | 숨긴 요소 `inert` | 미확인 | — | A1 |
| R28 | Motion 진입점 하나 | **해당 없음** | `motion/react` 0건, CSS 움직임은 `motion-*` 검사기 | — |
| R29 | 라벨+값은 `<dl>` | **부분** | `<dl>` 8곳 | 화면 몫, 장부에만 |
| R30 | 자료형 리뷰 | **해당 없음(리뷰 규칙)** | — | `pnpm review:ai` |
| R31 | MSW 핸들러 한 벌 | **의도적으로 다름** | MSW 0건. e2e는 진짜 Nest와 일회용 DB를 쓴다(`test:e2e:auth`) | 유지 |
| R32 | e2e 가로채기는 결제·외부 인증만, `NODE_ENV==='test'` 분기 금지 | **부분** | `menu-instant.spec.ts:29` `page.route` 1곳, test 분기 0건 | 장부에만 |
| R33 | 시나리오 제목부터 | **적용** | 테스트명 한국어 명세(AGENTS 14) | — |
| R34 | Faker + seed, 문구는 사전 참조 | **미적용** | faker 0건. e2e가 문구를 박는다 | 장부에만(시험 문화, 범위 밖) |
| R35 | 커버리지 임계값 | **미적용** | — | 장부에만 |
| R36 | 시험마다 상태 초기화 | **부분** | QueryClient는 시험마다 `createQueryClient` | — |
| R37 | `renderWithProviders` | **부분** | `__fixtures__` 렌더 도우미가 segment마다 있다 | — |
| R38 | `vitest-axe` | **미적용** | axe 0건. `jsx-a11y` 정적 검사만 | 장부에만 |
| R39 | PRD에 API 목록 칸 | **부분** | contracts operation이 목록이다 | — |
| R40 | AGENTS에 토큰 위치 | **적용** | web AGENTS "화면 토대" `eatbid.css` | — |
| R41 | 토큰 변경 따로 커밋 | **부분** | 문장 규칙 | — |
| R42 | 성능 PR 전후 숫자 | **적용** | `measure-before-optimizing` skill | — |
| R43 | 손 QA 목록 | **부분** | 디자인 리뷰 절(1366×768) | A1 |
| R44 | OAuth 콘솔 값 대장 | **부분** | `docs/operations/accounts-and-secrets.md` | D |
| R45 | revalidate 경로 비밀값 | **적용** | `internal/cache/revalidate/route.ts:15` 토큰 | — |
| R46 | 금지 패턴 게이트(레이아웃·메타·배선) | **부분** | 배선 줄 둘: 맨 `fetch`는 적용, 맨 `.catch(() => null)`은 미적용. 레이아웃·메타 줄은 A1 | `bare-catch-null`을 이 issue에서. 나머지는 A1 |

## 4. 상태·메시지·배치 노트

| 규칙 | 출처 | 상태 | 증거 | 할 일 |
|---|---|---|---|---|
| 상태 갈래마다 자리 하나·부품 하나 | ui-states C-1 | **적용** | web AGENTS "화면 상태" 표 | — |
| 실패 문장은 사전에서 | ui-states C-2 | **부분** | 화면 상태는 `@eatbid/state-words`, `notifyFailure` 직접 호출 11줄의 문장은 화면 리터럴(`customer-name.tsx:43` 등) | 요청 정책 PR에서 토스트 문장을 사전 키로 옮긴다 |
| 로딩이 10초 넘으면 실패로 | ui-states C-1-3 | **부분** | 시간 제한이 같은 일을 한다(8s→12s). 그러나 사전의 `LOADING_GIVES_UP_AFTER`(10s, `packages/state-words/src/customer-states.ts:53`)는 브라우저 예산 12s보다 짧고 이 값을 쓰는 코드는 0곳이다 | 시간 상수 PR에서 사전 값과 예산의 관계를 정한다 |
| 화면 안 쿼리는 훅이 `{kind}`로 | web AGENTS | **부분** | `use-area-catalog.ts:23`처럼 훅이 바꾼다. 뮤테이션 `isPending`을 화면에서 직접 읽는 곳 다수(`customer-name.tsx:91`) — 단추 처리 중 표시는 허용 갈래 | — |
| raw `<select>`·`<input>`·`<table>` 화면 직접 금지 | ui-states C-4-2 | **부분** | `<select>`·`<input>` 화면 직접 0곳(`Input` 부품). `<table>` 화면 직접 사용 12파일(부품 `shared/ui/table.tsx` 제외, 태그 14개) | 표 부품은 화면 몫, 장부에만 |
| 쓰기 실패는 경계 없이 폼 바닥 줄 | ui-states C-3 | **부분** | 폼 실패가 토스트(`customer-name.tsx:43`)이거나 화면마다 손 문장 | 폼 PR |
| 상한 숫자는 계약 상수를 부른다(`max-length-literal`) | placement §2 Zod 행 | **미적용** | `maxLength={100}` 등 5곳. `maxOperatorCustomerNameLength`처럼 계약 상수를 부르는 곳도 있다 | 폼 PR |
| `process.env` 직접 금지(env 스키마 하나) | placement §2 상수 행, F21 | **부분** | `process.env.` 15곳(login page·instrumentation·site-url·revalidate route) | D(#573) 몫(env), 장부에만 |
| 주소 손 잇기 금지(`url-hand-join`) | placement §2 라우트 행 | **적용(#616)** | 이름은 `route-hand-join`, 바뀐 파일에서 판정 | — |

## 5. 정할 일 — 부딪치는 것

- **폼 라이브러리**: ADR 0023(Accepted)과 가이드 P8은 TanStack Form을 고른다. 사장님은 react-hook-form을 지시했다. 쓰는 폼이 0곳이라 어느 쪽이든 옮기는 비용이 같으므로 지시를 따른다. ADR 0108이 0023의 폼 한 줄만 대체한다.
- **ROUTES 한 곳**: 전체 화면 표는 web AGENTS가 금지한다(typed route가 이미 존재를 검사). 사장님이 걱정한 "흩어진 URL"은 손으로 이은 동적 경로와 외부 주소이므로 그 둘을 한 곳으로 조인다. 대체 ADR은 쓰지 않는다.
- **시간 예산 순서**: DB 16s는 B가 바꾼다. 바뀌기 전에는 웹 12s도 DB보다 짧다. 그래서 #597은 무거운 조회 15s와 시간 초과 재시도 0을 남겼다.
- **배경 실패 토스트**: 가이드 0-(c)는 켠다. 우리 화면 훅은 실패를 이미 제자리에서 그리므로 끈다. 가이드가 틀린 것이 아니라 화면 쪽 꼴이 다르다. 훅이 "값 유지 + 작은 표시"로 바뀌면 다시 본다.

### 후속(장부에만)
- 200 응답 본문을 읽다가 연결이 끊기면 `request-contract.ts`의 `jsonBody`가 예외를 삼켜 `ContractResponseError`가 된다. 끊김이 계약 위반으로 보고되고 재시도도 안 된다(#597 재검토, 기존 결함).
- 위 1절의 `isError` 먼저 보는 훅 5곳.
- `/floor` 입구 링크(`routing/floor.ts`)가 싣는 query 이름(`region`·`period`·`view`·`month`)이 화면 parser(`months`·`business`·`area`)와 어긋나 값이 무시된다. `floor.test.ts`는 문자열만 비교한다(#616 재검토, 기존 결함). 다른 화면으로 가는 builder에는 그 화면 parser로 되읽는 시험을 둔다.
- Problem type 이름공간(`https://eatbid.dev/problems/`)을 Web(`external-urls.ts`)과 서버(`problem-details.filter.ts`)가 따로 갖는다. `packages/contracts`가 소유할 후보다.
- 사전 `LOADING_GIVES_UP_AFTER`(10초)를 읽는 화면이 0곳이라 브라우저 예산 12초가 실제 포기 시각이다. 둘을 잇는다(#608).

## 6. PR 묶음

| 순서 | PR | 들이는 것 | 검사기 |
|---|---|---|---|
| 1 | 이 장부 | — | — |
| 2 | 요청 정책 [#597](https://github.com/Lamyzm/eat-bid-service/pull/597) | 재시도 한 층·브라우저 12s·전역 onError는 보고만 | `query-policy-owner` |
| 2b | 실패를 값으로 | `report()`·`settle()`·토스트 문장 사전 | `bare-catch-null`, `react/no-danger`, `no-console` error |
| 3 | 시간 상수 한 곳 [#608](https://github.com/Lamyzm/eat-bid-service/pull/608) | `time-policy.ts`(신선도·재시도 대기·요청 예산·캐시 무효화). 실패 토스트 자동 닫지 않기는 되돌림(위 토스트 줄). 디바운스는 `useDeferredValue`가 이미 맡는다(타이머 금지 gate) | `time-literal` |
| 4 | URL 한 곳 [#616](https://github.com/Lamyzm/eat-bid-service/pull/616) | `routing/auction.ts`, `external-urls.ts`, web AGENTS 주소 자리 | `route-hand-join`, `external-url-literal` |
| 5 | 폼 | ADR 0108, RHF+zod 입구, 6곳 이전, NFC·상한 상수 | `form-entry`, `max-length-literal` |
