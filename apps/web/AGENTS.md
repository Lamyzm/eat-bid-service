# eatbid web 작업 계약

루트 [`AGENTS.md`](../../AGENTS.md)의 모든 규칙이 이 디렉터리에도 적용된다. 이 파일은
`apps/web`에서만 필요한 현재 구현 제약을 추가하며 별도 제품 정의를 만들지 않는다.

## 제품 경계

- 이 앱은 범용 admin starter가 아니라 eatbid 운영 워크스페이스다. 화면 의미와 우선순위는
  [`docs/product/roadmap.md`](../../docs/product/roadmap.md)에서 읽는다.
- 관측 사실, 분석 파생값, 사용자 작성 상태를 같은 라벨이나 필드로 합치지 않는다.
- 분석에는 표본 수, 기간/cohort, `as_of`, 계산 버전, 산출 시각과 원본 provenance를 함께
  표현한다. `unknown`, stale, 부분 수집을 정상값처럼 숨기지 않는다.
- 자동 NeaT 입력으로 해석될 기본값을 만들지 않는다. Web은 eaT 칸을 채우지 않는다(채우기는 확장의 몫, [ADR 0077](../../docs/adr/0077-extension-fills-amount-on-user-click.md)). 추천 투찰가는 근거(규칙 버전·검증 기간·예상 승률)와 함께
  기초금액 대비 % 하나를 크게 보이고 사정률을 앞세우지 않는다([ADR 0062](../../docs/adr/0062-recommended-bid-in-scope.md),
  [ADR 0074](../../docs/adr/0074-bid-value-shows-base-relative-percent.md)). 공고 상세 칸은 다시 그릴 때 따른다.

## 현재 기술 계약

- 목표 모듈 경계와 의존 방향은 [ADR 0023](../../docs/adr/0023-nextjs-web-modular-boundaries.md)과
  [Frontend application foundation](../../docs/architecture/frontend-application-foundation.md)을 따른다.
- 현재 manifest와 frozen lock은 Next.js `16.4.6`, React/React DOM `19.2.8`, TypeScript `5.9.3`,
  TanStack Query `5.102.8`, TanStack Form `1.33.5`, Tailwind CSS `4.3.3`을 사용한다. Tailwind v5를
  가정하지 않고 stable v4 lane을 유지한다.
- `typedRoutes: true`와 `next typegen && tsc --noEmit`을 사용한다. route 오류를 `as Route`, `as any` 또는
  `string` widening으로 숨기지 않는다.
- React Compiler는 annotation mode이며 아직 opt-in source가 없다. 첫 `"use memo"`에는 동작 regression과
  전후 성능 증거가 필요하다. Rust compiler path는 별도 감사 전까지 활성화하지 않는다.
- Cache Components는 [ADR 0028](../../docs/adr/0028-cache-components-and-self-hosted-cache.md) 조건 아래 켜져
  있다. `cookies()`·`headers()`·`params`·`searchParams`는 Suspense 안 loader에서만 await하고, root layout과
  shell은 static을 유지한다. `export const instant = false`는 legacy `/dashboard` layout과 공개 `/s/[token]`에만 두며
  canonical route에 새로 추가하지 않는다. nuqs adapter와 legacy infobar provider도 dashboard layout이
  소유하므로 canonical route에서 URL 상태가 필요하면 그 route의 Suspense 경계 안에서 새로 마운트한다. `use cache`는 `api/<resource>/server.ts` read 함수에만 허용하고 사용자별·session
  데이터에는 쓰지 않는다.
- `use cache` read 함수는 예상된 실패(404·사라진 cursor)를 예외 대신 `{ kind: ... }` 결과 값으로 돌려준다.
  캐시 경계를 넘은 예외는 Flight로 옮겨져 class 정체성을 잃으므로 호출자가 `instanceof`로 가려낼 수 없고,
  `notFound()`로 가야 할 404가 error 경계로 샌다. 예상 밖 실패만 그대로 던진다.
- 모노레포 package manager는 루트 `package.json`에 고정된 `pnpm 10.34.9`이다. 앱 내부
  script가 Bun 명령을 호출하더라도 workspace 설치·실행 계약을 Bun으로 바꾸지 않는다.
- Server Component를 기본으로 하고 브라우저 상태나 상호작용이 필요할 때만 `'use client'`를
  사용한다.
- 같은 endpoint의 consumer adapter와 `queryOptions()`는 해당 `api/<resource>`가 한 번 소유한다. capability별
  `api/types.ts → api/service.ts → api/queries.ts` 복제나 다른 capability 내부 역참조를 만들지 않는다.
- canonical API method/path/schema는 `packages/contracts` operation registry가 소유한다. Nest/OpenAPI/Web
  경로를 같은 semantic path definition에서 파생하고 frontend `ENDPOINTS` mirror나 `/api/v1/...` literal을
  만들지 않는다. API origin은 browser same-origin 또는 Git-owned non-secret runtime config가 소유한다. Web strict
  lint에 연결하는 repository endpoint gate를 우회하거나 예외 범위를 넓혀 신규 literal을 숨기지 않는다.
- Web은 `@eatbid/contracts` package root가 아니라 browser-safe resource/identifier subpath만 import한다.
  ingestion registry, generator, Node 전용 코드와 `@eatbid/domain` runtime을 client bundle에 넣지 않는다.
- API resource끼리 직접 import하지 않는다. browser-safe 공개 표면은 `index.ts`, internal origin/cookie/cache를
  쓰는 RSC 표면은 `server.ts`로 분리하고 server entry를 client-safe barrel에서 재수출하지 않는다.
- route는 metadata, RSC read/prefetch와 shell model 주입에 한해 API resource server entry를 직접 쓴다.
  shell은 제품 endpoint를 읽지 않고 상위 layout이 전달한 serializable view를 렌더링한다.
- segment의 여러 테스트가 함께 쓰는 test-only 표본과 렌더 도우미는 그 segment의 `__fixtures__`에 두며,
  production 모듈은 `__fixtures__`를 import하지 않는다.
- 한 route에만 필요한 presentation과 interactive leaf는 그 segment의 private 폴더에 둔다. 안쪽 배치는
  ADR 0075가 소유한다(아래 "route segment 안" 줄). 단순 조회 화면이나 두 곳에서 쓴다는 이유만으로 capability를 만들지 않는다. 독립된 사용자 intent,
  command/permission/feedback lifecycle 또는 여러 resource orchestration이 있을 때만 승격한다.
- raw `fetch`와 `Response` body decode는 `api/_transport`만 수행한다. resource는 승인된 request adapter에
  operation schema를 주입해 `unknown` public response를 parse한다. generic `res.json() as T`, resource의
  transport 우회와 수동 public DTO를 새로 만들지 않고 TanStack Query의 `AbortSignal`을 fetch까지 전달한다.
- 제품 데이터는 NestJS API 계약을 통해 읽는다. 새 화면을 mock store나 Next Route Handler의
  별도 업무 진실 원천에 연결하지 않는다.
- `/api/**`는 Nest ingress다. 신규 Next Route Handler는 별도 ADR, Web owner operation, non-`/api` prefix와
  ingress rule 없이는 만들지 않는다. Server Action에는 DB/domain/business logic을 넣지 않는다.
- URL 검색 상태는 기존 `nuqs` parser를 재사용한다.
- 화면 URL의 권위는 `app/` file-system과 generated route type이다. 값이 없는 path는 typed literal로 쓰고,
  값이 끼는 path는 한 번만 써도 builder로 만든다. 다른 화면으로 가는 주소(query 포함)는 `src/routing/<resource>.ts`,
  그 화면 안에서만 바꾸는 검색 상태 query는 같은 segment의 `_utils/<name>-search.ts`가 소유한다. 전체 `ROUTES`
  mirror, 존재하지 않는 placeholder와 `as Route` cast로 typecheck를 우회하지 않는다. 손으로 이은 `/…${값}`·
  `'/…' + 값`은 `route-hand-join`이 바뀐 파일에서 막는다(#570). `public/` 자산 경로는 해당하지 않는다. routing을 부를 수
  없는 `entities`·`shared`·`api`는 href를 `app`·`capabilities`에서 만들어 인자로 받는다.
- 바깥 `http(s)` 주소(운영 도메인·Problem type 이름)는 `src/shared/lib/external-urls.ts`에 이름 붙여 두고
  가져다 쓴다. 개발용 API origin만 `next.config.ts`가 읽는 `api/_transport/api-origin.ts`가 가진다(별칭 import 금지). `src` 아래 다른 production 파일의 주소 글자는 `external-url-literal`이 막는다(`next.config.ts`·시험은
  보지 않는다). 상대 주소·`mailto:`·`tel:`, XML 이름공간과 `https://schema.org/…` 어휘는 해당하지 않는다.
- `routing`은 Next `Route` type과 `@eatbid/contracts` identifier atom만 소비한다. Nest API operation path,
  network 호출, query key나 server state를 화면 route builder에 섞지 않는다.
- `src/` 최상위는 ADR 0023의 일곱 층(`app`·`shell`·`capabilities`·`api`·`routing`·`entities`·`shared`)과
  Next가 요구하는 파일(`proxy.ts`·`instrumentation*.ts`·`styles`·ambient 선언만 두는 `types`)뿐이다. 스타터가
  쓰던 수평 폴더 `components`·`hooks`·`lib`·`config`는 EAT-148에서 없앴으므로 다시 만들지 않는다. 범용
  primitive는 `shared/ui`, 범용 helper와 hook은 `shared/lib`, 위 머리·메뉴·계정 탭·명령 palette 같은 chrome은
  `shell/layout`, 한 화면 전용은 그 segment의 private 폴더가 소유한다.
- `entities`는 도메인을 알지만 화면에 매이지 않은 표시 조각의 자리다(ADR 0044-6). 올리는 조건은 하나,
  **두 화면 이상에서 실제로 쓴다**이며 미리 만들지 않는다. entity끼리 서로 import하지 않는다(`entity-cross-import`).
  한 화면만 쓰면 그 segment에 두고, 도메인을 모르는 primitive는 `shared`에 남긴다.
- route segment 안은 밖은 일, 안은 종류다(ADR 0075, 본보기 `app/(workspace)/work`).
  - 화면 폴더 바로 아래에는 Next 파일(`page`·`layout`·`loading`·`error`·`not-found` …)과 로더 `load-*.ts`(와 그 시험),
    `__fixtures__/`, 밑줄 붙은 종류 폴더 `_components/`·`_hooks/`·`_remotes/`·`_utils/`(조립·틀·뼈대·여러 일 공용)만 둔다.
    밑줄 없는 `components/`는 Next가 주소 조각으로 읽는다.
  - 사람이 이름 붙이는 일 하나는 `_<일>/`이고 그 안은 종류 폴더 한 겹 `components/`·`hooks/`·`remotes/`·`utils/`다(파일 있는
    종류만). 일이 하나뿐인 화면도 일 폴더를 둔다. `entities/<e>/`·`capabilities/<c>/`도 같은 꼴이며 capability 바로 아래에는
    공개 입구 `index.ts`·`server.ts`만 남는다.
  - 이름이 종류를 고른다. `.tsx`·css·`*.frame.ts`는 components, `use-*.ts`는 hooks, `*-queries.ts`와 `@/api`를 값으로 부르는
    `*.model.ts`는 remotes, 나머지 `.ts`(`present-*.ts` 포함)는 utils다. 시험은 원본 곁에 둔다.
  - `utils`는 React를 import하지 않고, `hooks`·`remotes`는 JSX를 만들지 않으며, `components`에는 렌더링하지 않는 모듈을
    두지 않는다(`*.frame.ts` 제외). 이 셋은 `lint:web-boundaries`가 변경 범위에서 검사한다.
  - 다른 화면의 사사 파일 import(`route-private`), ADR 0023 층 방향(`layer-direction`), 일 폴더 순환(`feature-cycle`)과
    entity·capability·shared 칸 순환(`slice-cycle`), 종류 폴더 자리(`kind-folder`·`kind-folder-mismatch`)도 같은 gate가 막는다.
    옛 위반은 `tools/architecture/web-boundaries/folder-baseline.json`에 있고 줄어들기만 한다. 고쳐서 사라진 열쇠는
    `pnpm lint:web-boundaries -- --prune-baseline`으로 지우며 목록에 새 열쇠를 손으로 넣지 않는다.
  - 걷을 화면(`/today`·`/review`·`/setup`·`/floor`·`/auctions/[auctionId]`)은 옮기지 않고 지운다. 새 화면은 처음부터 이 꼴로
    짓고, 남은 단위는 실질적으로 고치는 변경이 통째로 옮긴다.
- 아이콘은 `@/shared/ui/icons`의 registry에서 가져온다. `@tabler/icons-react`를 직접 import하는 자리는
  `shared/ui` primitive뿐이며 route·capability·shell 화면은 registry를 거친다. 같은 층의
  `shared/ui/workspace-icons`는 dock·계정 허브가 쓰는 좁은 재수출이라 registry와 함께 정리 대상이다.
- 내부 bigint ID는 HTTP 경계에서 선행 0 없는 양의 10진 문자열이다. JavaScript `Number`로
  변환하지 않는다. 상세 계약은 ADR 0018을 따른다.
- Button primitive는 시각·접근성·공통 press motion만 소유한다. 인증·권한·로깅·command는 capability의
  action component에서 합성한다.
- canonical 업무 route는 `ApplicationShell`의 위 머리(로고·메뉴 넷·계정 자리) chrome을 공유한다(screen-system §4).
  route layout에서 같은 셸 markup을 복제하거나 기획 없이 navigation 항목을 추가하지 않는다.

## 화면 상태

화면이 기다리거나 실패하는 모양은 네 갈래이고 갈래마다 맡는 자리가 하나다. 새 화면은 이 표에서 고르고 손 조건을 새로 짓지 않는다.

| 갈래 | 맡는 자리 | 부품 |
|---|---|---|
| 첫 읽기 | route의 `loading.tsx`와 page 안 `<Suspense fallback>` | 같은 `XxxScreenSkeleton` |
| 예상된 실패·빈 상태 | 로더가 돌려주는 `{ kind }` union을 화면이 `switch`로 고른다 | `EmptyState`·`ReadFailure`(`@/shared/ui/empty-state`) |
| 예상 밖 실패 | route의 `error.tsx` | 틀 있는 화면은 `RouteFailure`, 틀 없는 화면은 `PageErrorBoundary` |
| 다시 읽기·저장 중 | 그 자리의 작은 표시(단추의 처리 중, 칸 안 뼈대) | `LoadingButton`, `Skeleton` |

- `loading.tsx`는 sibling 화면 전용 `ScreenSkeleton` 하나만 반환한다. 실제 화면과 skeleton은 같은 frame과
  section 순서를 공유하며 refetch·mutation을 최초 route loading으로 위장하지 않는다.
- 403·404·사라진 cursor·연결 안 된 사업장처럼 화면이 할 말이 정해진 실패는 예외가 아니라 union의 한 갈래다. 위 "`use cache`
  read 함수" 줄의 까닭(경계를 넘은 예외는 class를 잃는다) 때문이다. `notFound()`로 갈 것은 union을 받은 화면이 부른다.
- 5xx·시간 초과·계약 위반처럼 화면이 할 말이 없는 실패만 던진다. 던진 오류는 가장 가까운 `error.tsx`가 받으므로 화면 route마다
  `error.tsx`를 두고, 화면과 같은 틀(`XxxFrame` 또는 뼈대와 같은 `PageFrame`·`PageHeader`) 안에 실패 한 덩이만 그린다. route
  group(`(workspace)`·`(admin)`)의 메뉴·탭은 layout에 있으므로 `error.tsx`가 있으면 남고, 없으면 오류가 `global-error.tsx`까지 올라가 셸째 갈린다.
- 실패·빈 칸의 문장은 `@eatbid/state-words` 상태 사전에서 가져온다. 화면에서 실패 문장을 새로 짓지 않는다.
- 화면 안에서 브라우저가 다시 읽는 값(TanStack Query)은 `isPending`·`isError`를 화면에서 곧장 가르지 않고, hook이 위와 같은
  `{ kind }` union으로 바꿔 돌려준다(본보기 `/work`의 `use-firm-search.ts`).
- Suspensive(`AsyncBoundary`·`useSuspenseQuery`)와 자체 화면 캐시는 들이지 않는다. 앞의 것은 실패를 던져 경계가 받는 방식이라
  예상된 실패를 값으로 돌려야 하는 `use cache` 경계와 맞지 않고, 뒤의 것은 Cache Components(ADR 0028)가 다시 연 route를 이미 보존한다.

## 화면과 코드

- eatbid Web은 한국어 프로젝트다. 사람이 읽는 문서·화면 문구·테스트명·커밋 메시지·이유 주석과
  에이전트 작업 보고는 한국어를 기본으로 한다. 코드 식별자, 라이브러리 고유명, 명령과 외부 원문만
  정확성을 위해 필요한 범위에서 영문을 유지한다.
- 신규·실질 변경 production 모듈은 directive와 import보다 앞에 `@module 책임:` 한국어 설명을 둔다.
  화면 문구나 코드를 반복하지 말고 해당 파일이 소유하는 UI·상태·경계를 한 문장으로 설명한다.
- 한 화면의 1차 질문과 주 행동은 하나로 유지한다.
- 확정 사실을 먼저, 직접 비교를 다음에, 원자료·산식·revision을 상세 단계에 둔다.
- 상태는 색만으로 전달하지 않고 텍스트를 함께 제공한다.
- 의미 요소 선택, 접근 가능한 이름·역할·상태, 폼 연결, 표 머리글, 초점 이동과 숨김의 종류는
  [`eatbid-web-accessibility`](../../.agents/skills/eatbid-web-accessibility/SKILL.md) skill이 소유한다.
  기계 검사는 `.oxlintrc.json`의 `jsx-a11y` 규칙이며 severity를 낮추거나 `categories.correctness`를
  내려 우회하지 않는다.
- 화면 문구를 enum이나 계산 로직으로 다시 읽지 않는다.
- 화면 문구는 사용자가 할 일과 실패만 말한다. 내부 결정과 구현 사정(초기화, 워크스페이스 생성, 의존성,
  캐시, 역할 식별자)을 설명하지 않는다. 문구를 이유로 내부 상태를 없애거나 실패를 빈 상태로 바꾸지 않고,
  계약 union과 명시적 command는 그대로 둔 채 표현만 사용자 언어로 옮긴다.
- formatting은 single quote, JSX single quote, no trailing comma, 2-space indent를 따른다.
- source가 300줄을 넘으면 책임 분리를 검토한다. 유지할 경우 reason, owner와 다음 split trigger가 있는
  명시적 waiver가 필요하다. waiver는 파일 머리 주석의
  `@boundary-waiver source-file-size owner=#N reason="…" splitTrigger="…"` 한 줄이며(owner는 GitHub issue
  번호이고, Linear 시절 waiver의 `EAT-N`은 지울 때까지 읽는다) `lint:web-boundaries`가
  읽는다. reason·splitTrigger는 한국어 문장이고, 파일이 300줄 이하로 돌아오면 waiver를 지운다(stale waiver는
  실패). 다른 규칙은 waiver로 면제할 수 없다.
- 신규·변경 테스트 이름은 한국어로 작성한다.
- 기존 hook·shared helper·`es-toolkit` 재사용과 React/Next advisory 검토는 `pnpm review:ai`의 실제
  저장소 근거를 사용한다. AI finding은 자동 수정하거나 lint·type·test·architecture 판정을 대체하지 않는다.

## 화면 토대

값·부품·검사의 표는 [`docs/product/screen-system.md`](../../docs/product/screen-system.md) §9.4가 소유한다. 코드에서 지킬 것만 둔다.

- 색·면·반경·글자·폭 토큰은 `src/styles/themes/eatbid.css` 하나에만 있다. 테마를 고르는 장치는 없고 밝게·어둡게만 있다.
  두 번째 테마 파일, 초록 계열 클래스, 그 파일 밖의 색 글자값(`#hex`·`rgb()`·`oklch()`)은 `lint:web-boundaries`가 막는다.
- 글자는 네 단(`text-label`·`text-body`·`text-title`·`text-value`)이고 첫 방문 랜딩만 제목 두 단(`text-headline`·`text-display`)을 더 쓴다. 반경은 셋(`rounded-chip`·`rounded-control`·`rounded-panel`)이다.
  `text-[Npx]`와 `w-[Npx]`·`max-w-[…]` 같은 임의 값을 새로 쓰지 않는다.
- 화면은 `PageFrame`·`PageHeader`(`@/shared/ui/page-frame`)로 시작하고 뼈대도 같은 틀을 쓴다. 폭은 `width`(`narrow`·`wide`·`fill`)
  하나로 고르고 기본값은 없다. 머리 줄과 내용은 같은 상한에서 왼쪽에 붙고, 그 상한은 shell CSS가 정한다
  (screen-system §4). page·layout·`*-frame` 파일에서 `max-w-*`·`mx-auto`·`w-[Npx]`로 폭을 손으로 정하지 않는다. 누르는 것은 `Button` 또는
  `pressable`, 토스트는 `@/shared/ui/notify`, 숫자 표기는 `@/shared/lib/number-format`만 쓴다.
- 옛 위반은 폴더 꼴과 같은 기준 목록에서 줄어들기만 한다. 화면 글은 `pnpm copy:lint`가 따로 본다.

## 화면 글

화면 글을 쓰거나 고치기 전에 [`docs/product/ui-words.md`](../../docs/product/ui-words.md)를 연다(초안 — 원칙과 낱말 표가 있다).
여기에는 코드에서 지킬 것만 둔다.

- 화면은 사장님 질문(얼마 넣나·지난달 잘했나·놓친 공고가 있나)에 답한다. 방법 검증·회차·무작위 비교·계산 버전(`…판`)·방법
  이름 같은 우리 연구 말을 사용자 화면에 쓰지 않는다. 그런 값이 필요하면 운영자 화면에 둔다.
- 한 질문에는 한 답만 낸다. 같은 금액 질문에 방법 여럿의 값을 나란히 두지 않는다.
- 줄은 학교·업체 이름이 먼저, 숫자 하나가 다음, 근거는 누를 때 열린다. 단서 문장을 본문 자리에 늘어놓지 않는다.
- 값은 기초금액 대비 %로, 하한율 묶음 머리가 분모를 말하게 낸다(ADR 0074). 원 금액은 확인용으로만 작게 둔다.
- 숫자를 `·`로 이은 띠, 기호만으로 뜻을 전하지 않는다. 한 줄에 한 사실을 문장으로 쓴다.
- 성적은 기대와 함께, 여러 달을 쌓아 보여 준다. "보장"·"반드시"를 쓰지 않는다.
- 금액을 낼 수 없으면 그 칸에서 한 문장으로 까닭을 말하고, 쓸 수 없는 값을 "참고로만" 붙여 내지 않는다.
- 새 글을 쓰면 [`ext-korean-humanizer`](../../.agents/skills/ext-korean-humanizer/SKILL.md)로 한 번 짚고, 낱말을 바꿀 때는 그 글을 찾는
  시험·e2e도 함께 grep한다. 리뷰는 [`REVIEW.md`](../../REVIEW.md) 1절 화면 문구 줄을 따른다.

## 디자인 리뷰

화면을 바꾸는 일은 이 절차를 거쳐야 PR이 열리고 병합된다. 기억이나 brief에 기대지 않도록 `pnpm workflow:pr`과 PR CI의
`화면 PR 디자인 리뷰 기록` job이 같은 판정 함수(`tools/agent-workflow/design-review.mjs`)로 본문을 본다(#435).

- **대상**: `apps/web/src` 아래의 `.tsx`·`.css`, Web의 `_ui` 폴더 전체, 확장의 `src/panel`과 `entrypoints/sidepanel`·`practice`,
  화면 글 사전 `packages/state-words/src`. 시험(`*.test.*`·`*.spec.*`)과 `__fixtures__`만 바꾼 변경은 대상이 아니다.
- **문구만 바꾼 작은 변경도 대상이다.** 줄 수로 "작다"를 가르면 경계 아래로 쪼개 피할 수 있고, 화면 글은 바로
  `ext-korean-humanizer`가 봐야 하는 자리다. 닿지 않는 스킬은 `해당 없음 — 까닭` 한 줄로 끝난다. 예외 목록은 두지 않는다(ADR 0042).
- **참고 조사가 첫 단계다.** 화면을 기획하거나 만들기 전에 한다. 먼저 이 화면이 푸는 문제를 한 문장으로 적는다.
  그리고 시중 서비스가 같은 문제를 어떤 UI·기능으로 풀었는지 사례를 모은다. 다른 분야의 사례도 포함한다. 사례마다
  "그들의 풀이 → 우리에게 옮길 것"을 한 줄로 적는다.
  - 사례는 3~6개다. 사례마다 링크, 가져올 것, 가져오지 않을 것과 그 까닭을 적는다.
  - 겉모양이 비슷한 화면만 모은 조사는 이 규칙을 채우지 못한다. 사례는 **같은 문제를 푼** 화면이어야 하고, 닮은 생김새는 사례가 될 까닭이 아니다.
  - 디자인 뿌리는 토스증권 같은 국내 대기업 서비스다. 방향에 맞는 다른 사이트의 디자인·기능도 참고한다.
    공식 디자인 시스템 문서와 실제 서비스 화면을 블로그 글보다 앞에 둔다.
  - 다른 서비스를 베끼지 않는다. 옮기는 것은 풀이의 원리이고 그 서비스의 생김새·이름·그림이 아니다.
  - 조사는 Artifact로 올리고 PR 본문 `참고 조사` 줄에 링크를 적는다. 기획 기록에도 같은 절을 둔다
    ([`docs/product/decisions/README.md`](../../docs/product/decisions/README.md) "새 PDR 형식").
  - 기존 화면의 문구·버그만 고치는 변경은 `참고 조사: 해당 없음 — 까닭`으로 적는다. 새 배치·새 기능·새 화면은 해당 없음이 아니다.
- **리뷰어**: 화면을 만든 세션이 아닌 새 세션이나 서브에이전트가 한다. 만든 쪽의 채점은 통과만 돌려준다.
- **스킬 다섯**을 리뷰어가 각각 연다: [`ext-interfaces`](../../.agents/skills/ext-interfaces/SKILL.md)(시각 마감),
  [`ext-ui-ux-pro-max`](../../.agents/skills/ext-ui-ux-pro-max/SKILL.md)(화면 구조·UX 점검표),
  [`web-design-guidelines`](.agents/skills/web-design-guidelines/SKILL.md)(웹 인터페이스 지침),
  [`eatbid-web-accessibility`](../../.agents/skills/eatbid-web-accessibility/SKILL.md)(접근성),
  [`ext-korean-humanizer`](../../.agents/skills/ext-korean-humanizer/SKILL.md)(화면 글). 여기에 독립 반증 리뷰(안이 왜 틀렸는지 찾기)를 더한다.
- **문장 근거 표**: 새로 쓰거나 고친 문장(제목·단추·안내·빈 화면·오류·도움말)마다 비슷한 뜻으로 국내 서비스가 실제로 쓴 문장을
  그대로 옮겨 붙인다. 못 찾으면 그 문장을 다시 쓴다. 꼴과 까닭은 [`ui-words.md`](../../docs/product/ui-words.md)
  "문장을 실제 쓰임에 댄다"가 소유한다. 낱말을 막는 목록으로 어색함을 막지 않는다 — 낱말 금지가 말을 짓게 만들었다(#479).
- **소리 내 읽기 리뷰어**(고정, 하나): 화면을 만든 쪽도 스킬 다섯을 돈 리뷰어도 아닌 새 서브에이전트다. 받는 것은 문장 근거 표와
  바뀐 화면 문장뿐이고, 50대 식자재 업체 사장님이 소리 내 읽는다고 보고 어색한 문장만 짚는다. 시각·구조·낱말 목록은 보지 않는다.
  짚는 기준은 하나다: 한국 회사가 그 문장을 실제로 그렇게 쓰는가. 근거 칸의 문장이 우리 문장과 뜻이 다르거나 지어낸 것으로
  보이면 그것도 짚는다. 짚은 문장은 고치거나 근거를 다시 찾고 회차를 센다.
- **막는 지적은 고친다.** 고친 뒤 다시 리뷰받고, 회차를 센다. 막지 않는 지적은 처리(고침·보류와 까닭)를 적는다.
- **증거**: PC 1366×768에서 실제로 띄운 화면의 스크린샷을 남긴다. 시안을 만들었으면 Artifact로 올리고 링크를 적는다.
- **기록 자리**: PR 본문의 `## 디자인 리뷰` 절이다(꼴은 [`.github/PULL_REQUEST_TEMPLATE.md`](../../.github/PULL_REQUEST_TEMPLATE.md)).
  `참고 조사`(조사 Artifact나 사례 링크 하나 이상, 또는 `해당 없음 — 까닭`), `리뷰어`, `독립 리뷰 회차`(1 이상), 스킬 다섯 줄과 `소리 내 읽기` 줄(각각 `통과`·`고침`·`해당 없음 — 까닭`으로 시작), `### 문장 근거` 표(네 칸이 다 찬 줄, 또는 `새 문장 없음 — 까닭`), `스크린샷(PC 1366×768)`,
  `시안`(링크 또는 `없음 — 까닭`), `### 지적과 처리` 표(회차·지적·처리, 없으면 `지적 없음`)가 모두 있어야 한다.
  `pnpm workflow:pr -- --body-file <절을 담은 파일>`로 넘긴다. 이미 연 PR이면 같은 명령이 본문을 바꾸고, CI는
  실패한 job만 다시 돌리면(`gh run rerun <id> --failed`) 고친 본문으로 판정한다.
- 게이트는 기록의 구조만 본다. 리뷰가 잘 됐는지는 사람이 보고, AI 지적은 advisory다(AGENTS 22).
- 게이트 PR(#437) 병합 전에 연 PR은 건너뛴다. 그 뒤에 여는 PR부터 적용한다. `소리 내 읽기` 줄과 `### 문장 근거` 표는 그 둘을 들인 PR(#479)이 병합된 뒤에 연 PR부터 본다.

## 검증 명령

변경 범위에 맞는 최소 명령을 루트에서 실행한다.

```text
pnpm --filter @eatbid/web typecheck
pnpm --filter @eatbid/web lint
pnpm --filter @eatbid/web test:e2e:foundation
pnpm --filter @eatbid/web build
```

빌드가 필요하지 않은 문서·문구 변경에 전체 build를 의례적으로 강제하지 않는다. 실행한 명령과
실행하지 못한 검증은 PR evidence에 정확히 남긴다.
