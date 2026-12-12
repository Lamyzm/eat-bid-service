---
id: GUIDE-AUDIT-A1
status: active
canonical_for: guide-audit-screen-skeleton
last_reviewed: 2026-12-10
review_trigger: shell-width-or-metadata-rule-change
---

# 가이드 대조 A1 — 화면 뼈대(셸·폭·대화면·메타데이터·탭 제목·CSS)

> issue #569. 조사일 2026-12-10, 기준 `origin/main` `d21f89c4`.
> 가이드 원문: `C:/Users/kano/research_notes/새 프로젝트 구조 회고/guide/`(저장소 밖, 사장님 개인 조사 노트).
> 이 장부는 규칙 한 줄마다 우리 코드의 상태를 grep 증거로 적는다. 사장님 지시는 "부정적으로 보지 말고 들을 수 있는 건 최대한
> 다 들인다"이다. 그래서 "의도적으로 다름"은 가이드의 목적을 우리 구조에서 다른 방법으로 이미 이루거나, Accepted ADR·제품
> 결정과 정면으로 부딪힐 때만 쓴다. 나머지는 모두 할 일로 들인다.

## 0. 읽는 법

- **상태**: `적용`(코드가 규칙대로다) · `부분`(일부만, 또는 문장만 있고 검사기가 없다) · `미적용` · `의도적으로 다름`.
- **증거**: `경로:줄` 또는 `grep 패턴 → 건수`. grep은 `apps/web/src`의 `.ts`·`.tsx`·`.css`에서 시험(`*.test.*`)과
  `__fixtures__`를 뺀 수다.
- **할 일**은 아래 PR 단계 중 하나로 들어간다. 단계는 작게, 이 순서로 낸다.

| 단계 | 가지 | 무엇 | 화면이 바뀌나 |
|---|---|---|---|
| ① | `docs/569-guide-audit-screen-skeleton` | 이 장부 | 아니오 |
| ② | `feat/569-shell-hygiene` | 셸 위생(가로 넘침·당겨서 새로고침·한국어 줄바꿈·뷰포트) + R46 레이아웃 금지 패턴 검사기 | 거의 아니오 |
| ③ | `feat/569-metadata-center` | 메타데이터·탭 제목 중앙화(`constructMetadata`·`siteTitle`) + 화면마다 탭 제목 + 메타 금지 패턴 검사기 | 탭 제목만 |
| ④ | `feat/569-width-policy` | 폭 정책 A안(폭 셋·셸과 제목 자리 고정) + 대화면 폭 e2e + 틀 금지 패턴 검사기 | 예 — 디자인 리뷰 |
| ⑤ | `feat/569-toast-placement` | 셸 안 토스트 자리(배선은 #570) | 예 — 작음 |

## 1. 대화면에서 폭 규칙을 안 가져가면 — 온누리에서 무엇이 왜 문제가 됐나

사장님이 짚은 질문에 먼저 답한다.

- **온누리(뭇별)**: 1366 노트북을 기준으로 짰다. 흰 판의 폭이 화면마다 6~7가지였고 판째 가운데로 보냈다(B안). 1366에서는
  어느 판도 상한에 닿지 않아 다 같아 보였다. 1920·2560에서야 판 폭이 갈리면서 **쪽을 옮길 때마다 제목의 x가 일곱 자리로,
  최대 584px 튀었다**(P16 근거 `fe_wide_screen_width_policy.md` §5). 원인은 폭을 화면(page)이 골랐기 때문이고, 검사기가 없어
  AI가 가까운 화면의 `max-w-*`를 베껴 종류가 계속 늘었다(onnuri.md §3 "AI는 가장 가까운 예를 베낀다").
- **우리(eatbid) 지금**: 폭이 한 가지뿐이다(`--container-page: 1280px`, `apps/web/src/styles/themes/eatbid.css:219`). 머리 안쪽과
  `PageFrame`이 같은 1280에서 멈추고 창 가운데에 선다(`apps/web/src/shell/layout/workspace-layout.css` "가운데 정렬은 여기 한 곳만").
  그래서 **제목 x가 튀는 문제는 없다**. 대신 반대 문제가 있다.
  - 1920에서 본문 좌우에 320px씩, 2560에서 640px씩 빈 바탕이 생긴다. 사장님이 PC를 주로 쓰고(메모리 "PC 뷰가 메인") 표·차트가
    많은 화면(결과·넣을 공고·공고 분석)이 넓은 화면을 못 쓴다.
  - screen-system.md §4는 이미 "공고 분석은 최대 폭 제한 없이 가용 폭을 모두 쓴다, 홈·설정은 읽기 폭"이라고 **폭이 셋이어야
    한다는 요구**를 적어 두었는데, 코드는 한 가지 폭(1280)만 있다. 문장 규칙이 코드에 안 닿은 사례다.
  - 운영 틀(`/admin`)은 왼쪽 메뉴라 같은 `[data-page-frame]` 가운데 정렬이 메뉴 오른쪽 칸 안에서 일어난다. 업무 화면과 운영 화면의
    제목 x가 다르지만, 둘은 다른 일로 넘어가는 곳이라 가이드도 허용한다(§2-1-1 "종류가 바뀌는 곳은 다른 일로 넘어가는 곳에만").
- **결론**: 가이드 A안(셸·흰 판은 늘 같은 자리, 상한은 판 안 내용에만, 폭 셋)을 들인다(단계 ④). 폭 종류를 **화면이 아니라 틀이
  기본값 없이 고르게** 하고, 2560에서 내용 폭 값이 셋 이하·제목 x 하나·가로 넘침 0을 e2e로 막는다. 1366만 보고 확인하지 않는다.

## 2. 메타데이터를 어떻게 쓸지

- 지금: 루트 layout 한 곳이 `openGraph`·`twitter`를 리터럴로 짓고(`apps/web/src/app/layout.tsx:24-45`), 화면 15개 중 공개 화면 둘
  (`privacy`·`terms`)만 `metadata`를 낸다. **업무 화면 13개는 모두 탭 제목이 같다**(`eatbid — 학교급식 입찰 기록`). 탭을 여러 개
  띄우면 구별이 안 된다.
- 들일 것(단계 ③): 제목 조립 함수 `siteTitle(page)` 하나와 메타데이터 함수 `constructMetadata({ title, description, path, noIndex })`
  하나를 `shell/site/`에 두고, 루트와 모든 화면이 그것만 부른다. 화면마다 `metadata.title`을 갖고(동적 화면은
  `generateMetadata`), `openGraph` 리터럴은 그 함수 밖에서 막는다. `document.title =`·JSX `<title>`은 검사기로 막는다.
- 실시간 탭 제목(`useLiveTitle`)은 지금 쓰는 화면이 없다. 넣을 자리(개찰 중 남은 시간 등)가 생길 때 P17 그대로 들인다 — 그
  전에 훅만 먼저 만들지 않는다(쓰지 않는 코드).

## 3. 토스트를 언제 쓰나 — 셸 안 자리

- 가이드(원칙 §1-1 토스트 줄): 토스트는 **보조로만**. 결과는 행동한 자리에서도 보인다. 토스트에만 있는 정보 금지. 에러 토스트는
  자동으로 닫지 않는다. 멘토 "되도록 쓰지 말라"(스크린 리더).
- 우리 지금: 같은 규칙이 이미 있다 — 토스트 입구는 `notifyFailure` 하나(`apps/web/src/shared/ui/notify.ts`), `sonner` import는 두
  파일만(`design-tokens.mjs` `toast-owner` 규칙), "누른 자리의 결과는 그 자리가 말한다"(screen-system §9.4). **적용**.
- 남은 것은 자리다. 지금 `position='top-center'`(`apps/web/src/shared/ui/sonner.tsx`)라 69px 위 머리 위에 겹쳐 메뉴·계정 자리를
  가린다. 셸 안 자리는 **아래 가운데**로 정한다(단계 ⑤). 근거: 위 머리는 늘 붙어 있는 크롬이고(sticky), 오른쪽 보조 패널(xl
  320px)과 운영 왼쪽 메뉴(256px)를 피하는 자리가 아래 가운데다. 에러 토스트를 자동으로 닫지 않는 배선과 지속 시간은 #570(A2)이
  맡고 이 자리 결정은 #570에 댓글로 맞춘다.

## 4. 대조 장부

### 4-1. 코드패턴-프론트 P16 — 앱 셸 레이아웃 + 폭 정책

| # | 규칙 | 상태 | 증거 | 할 일 |
|---|---|---|---|---|
| P16-1 | 높이·폭은 브라우저가 계산, 레이아웃 파일이 소유. JS는 동작이 달라질 때만 화면 크기를 안다 | 적용 | `innerWidth\|innerHeight\|offsetHeight` → 0. `matchMedia`는 `use-wide-workspace.ts`(보조 패널 ↔ Sheet, 동작이 다른 부품)·`state-art.tsx`·`theme-transition.ts`(움직임 줄이기 질의)뿐 | ② 검사기로 고정 |
| P16-2 | 폭 종류 셋 `narrow 1120`·`wide 1760`·`fill 2560` | 미적용 | `eatbid.css:219-221` `--container-page 1280`·`--container-read 720`·`--container-notice 560`. 화면 틀 폭은 1280 하나 | ④ 토큰 셋 추가 |
| P16-3 | A안: 흰 판과 셸은 늘 같은 자리, 상한은 판 안 내용 덩이에만 → 제목 x 고정 | 미적용 | `workspace-layout.css` `[data-page-frame]{max-width:var(--container-page);margin-inline:auto}` — 판째 가운데(B안 꼴, 폭이 하나라 x는 안 튐) | ④ |
| P16-4 | 남는 폭 순서: 곁 칸 → 열·칸 더하기 → 상한에서 멈춤. 줄 길이를 늘이지 않는다 | 부분 | 보조 패널(`DockSlotHost` 320px, `workspace-layout.css` xl)이 곁 칸. 넓어질 때 열을 더하는 화면은 없음(1280에서 멈춤) | ④ 폭 종류 도입 뒤 화면별 후속(이 PR은 틀만) |
| P16-5 | 유형이 띠·곁을 정한다. 화면이 고르지 않는다 | 부분 | 곁 칸은 셸이 소유(`application-shell.tsx` `DockSlotHost`). 띠(대상 띠)는 화면이 각자 그림 | ④ 틀에 `band`·`aside` 자리 없음 → 화면에 실제 띠가 생길 때 추가(빈 슬롯 미리 안 만듦) |
| P16-6 | 판 안 양옆 여백 허용, 내용 덩이 안 빈칸 금지 | 적용 | 단일 폭이라 덩이 안 빈칸 없음 | ④ e2e로 고정 |
| P16-7 | 폭 숫자는 토큰 파일 한 곳 | 적용 | 폭 토큰은 `eatbid.css` 하나(#240, `apps/web/AGENTS.md` "화면 토대"). 가이드의 `styles/tokens/layout.css` 대신 테마 파일 | 의도적으로 다름(자리만) — #240이 "색·면·반경·글자·폭 토큰은 eatbid.css 하나"로 정함. 같은 "한 곳" |
| P16-8 | 루트 layout에는 폭·내비가 없다. `viewport`는 루트에서 한 번 | 적용 | `app/layout.tsx` — 폭·메뉴 없음, `export const viewport` 한 번 | — |
| P16-9 | `viewport.themeColor` light/dark 두 값(media) | 부분 | `app/layout.tsx:47-49` light 하나 + 첫 paint 전 inline script가 dark로 바꿈(사용자가 고른 명암까지 따르려고) | ② media 두 값을 넣고 script는 사용자가 직접 고른 경우만 덮게 줄인다 |
| P16-10 | `userScalable:false`·`maximumScale:1` 금지 | 적용 | `userScalable\|maximumScale\|user-scalable` → 0 | ② 검사기 |
| P16-11 | `viewportFit:'cover'`를 켰을 때만 safe-area 패딩, 안 켜면 `env()` 안 씀 | 적용 | `viewportFit` → 0, `safe-area` → 0 | — |
| P16-12 | `interactiveWidget`는 키보드 위 입력창 있는 앱만 | 적용(해당 없음) | 키보드 위에 붙는 입력창 없음 | — |
| P16-13 | 셸: 문서(body) 스크롤, `min-h-dvh`, 높이 숫자 없음 | 부분 | `application-shell.tsx:30`·`public-shell.tsx:12`·`admin-frame.tsx:66` `min-h-dvh` 적용. 위 머리 높이 `--workspace-header-height: 69px`(`workspace-layout.css`) 숫자 하나 | 의도적으로 다름(작게) — 가이드도 `--header-h` 하나는 허용. 그 변수를 sticky `top`과 보조 패널 높이 계산에만 씀. ② 검사기는 `calc(100dvh-NNpx)` 손 빼기만 막음 |
| P16-14 | 셸 grid `grid-rows-[auto_1fr_auto]` + 전역 `overflow-x-clip`(hidden 금지) | 부분 | 셸은 `flex flex-col`(같은 효과). **`body`에 `overflow-x-hidden`**(`app/layout.tsx:57`) — 금지 패턴, sticky를 깰 수 있음 | ② `overflow-x-clip`으로 |
| P16-15 | 보이고 숨기기는 CSS(`hidden md:block`) | 적용 | `admin-frame.tsx` 주석·`md:block`/`md:hidden`, `useIsMobile` → 0 | ② 검사기 |
| P16-16 | `PageSheet kind` 기본값 없음 — 유형을 꼭 고르게 | 미적용 | `shared/ui/page-frame.tsx` `PageFrame`에 폭 prop 없음 | ④ `width` 필수 prop |
| P16-17 | 머리 줄(빵부스러기·제목·동작)은 상한 밖이라 x 고정, 본문만 상한 | 미적용 | `PageHeader`가 `PageFrame` 상한 안 | ④ |
| P16-18 | 폭 종류는 라우트 그룹 layout이 고른다(`(narrow)/(wide)/(fill)`) | 의도적으로 다름 | 가이드 §2-1-1이 허용한 대안 "`PageFrame variant` — 기본값 없음, 꼭 고르게"를 쓴다. 라우트 그룹을 새로 짜면 걷을 화면(`/today`·`/review`·`/floor`·`/auctions/[auctionId]`)을 옮겨야 하는데 `apps/web/AGENTS.md`가 "걷을 화면은 옮기지 않고 지운다"고 정함(ADR 0075 이행) | ④ 틀 prop + 검사기(화면 파일이 폭을 정하지 못하게) |
| P16-19 | `useMediaQuery`는 `useSyncExternalStore`+`matchMedia change`, 숫자는 breakpoint 상수 하나에서 | 적용 | `shared/lib/use-wide-workspace.ts`(구독형), `shared/lib/breakpoints.ts` ↔ `styles/tokens/breakpoints.css`, 일치는 `breakpoints.test.ts` | — |
| P16-20 | e2e 폭 단언: 1366·1920·2560·3440·3840에서 판 하나·내용 폭 ≤3·제목 x 하나·가로 넘침 0, 라우트는 `app/`을 읽어 자동 | 미적용 | `e2e/support/viewports.ts` 1920까지. `getBoundingClientRect().left`·`scrollWidth` 단언 → 0 | ④ `e2e/layout-width.spec.ts` |
| P16-21 | Playwright 프로젝트 Desktop Chrome·iPhone WebKit·Pixel Chromium, 사이드바 펼침·접힘 | 부분 | `playwright.config.ts` 데스크톱 Chromium 위주, 폭은 `setViewportSize`로 | 후속(#570·D 범위와 함께 — CI 시간 예산 확인 필요) |
| P16-22 | 출시 전 실기기 셋(iOS Safari·삼성 인터넷·카카오톡 인앱) | 미적용 | 기록 없음 | 후속 — 사람이 하는 확인. 출시 체크리스트 몫 |
| P16-금1 | 화면 파일의 `max-w-*`·`w-[NNNpx]`·`min-h-screen`·`h-[calc(...)]`·화면 배치용 `sm:`~`2xl:` | 부분 | `w-[Npx]`·`mx-auto+max-w-`는 이미 검사(`design-tokens.mjs` `arbitrary-width`·`frame-bypass`, 옛 위반 기준 목록). `min-h-screen` → 0. 화면 틀 `max-w-*`만 따로 검사 없음 | ④ `page.tsx`·`*-frame.tsx`·`layout.tsx`에서 `max-w-` 금지(새 규칙, 옛 위반 0으로 시작) |
| P16-금2 | `h-screen`·`100vh`·vh/dvh 섞기·`calc(100dvh-36px)`·`--vh` | 부분 | `h-screen` 0, `--vh` 0, `100vh` 1(`app/global-error.tsx:20` 인라인 style), `calc(100dvh - var(--workspace-header-height))` 1(변수 사용 — 숫자 손 빼기 아님) | ② global-error `100dvh`로, 검사기 |
| P16-금3 | `window.innerWidth` state 초기값·`offsetHeight` 레이아웃 계산 | 적용 | 0건 | ② 검사기 |
| P16-금4 | `useIsMobile`로 보이고 숨기기 | 적용 | 0건 | ② 검사기 |
| P16-금5 | 안쪽 `overflow-y-auto` 스크롤 셸을 기본으로 | 적용 | 셸은 문서 스크롤. 안쪽 스크롤은 보조 패널(`workspace-layout.css` xl)·운영 메뉴(`admin-frame.tsx`)처럼 "패널이 따로 스크롤"이 요구된 자리뿐 | — |
| P16-금6 | 가로 넘침 막기에 `overflow-x-hidden` | 미적용 | `body`(`app/layout.tsx:57`). 나머지 3건은 shadcn 팝업 목록(`command.tsx:89`·`dropdown-menu.tsx:43`·`select.tsx:86` — 안쪽 스크롤 컨테이너라 sticky 문제 없음) | ② body → `overflow-x-clip`, 검사기는 셸·layout·body만 |
| P16-금7 | body에 `overscroll-none` | 미적용 | `app/layout.tsx:57` body 클래스, `styles/theme.css:4-6` `body{@apply overscroll-none}` — 두 곳 | ② 둘 다 지운다(당겨서 새로고침 복구). 안쪽 패널은 이미 `overscroll-behavior: contain`(`workspace-layout.css`) |
| P16-금8 | 스크롤이 생겼다 사라지는 패널에 `scrollbar-gutter: stable` | 미적용 | 0건 | ② 보조 패널 스크롤 칸에 |
| P16-금9 | 1366 하나로만 설계·확인 | 부분 | 디자인 리뷰 증거가 "PC 1366×768"(`apps/web/AGENTS.md` 디자인 리뷰) | ④ 폭 e2e + 이 issue의 확인 폭 1024·1366·1920·2560 |

### 4-2. 코드패턴-프론트 P17 — 메타데이터·탭 제목 중앙화

| # | 규칙 | 상태 | 증거 | 할 일 |
|---|---|---|---|---|
| P17-1 | 제목·설명·OG·canonical은 함수 하나(`constructMetadata`)가 짓는다 | 미적용 | `app/layout.tsx:24-45` 리터럴, `privacy/page.tsx:15`·`terms/page.tsx:14` 각자 | ③ `shell/site/metadata.ts` |
| P17-2 | 제목 조립 규칙 `{실시간} · {페이지} \| {사이트}` 상수 하나(`TITLE_TEMPLATE`·`siteTitle`) | 부분 | 템플릿 `'%s \| eatbid'`이 루트에 리터럴로 한 번 | ③ 상수로 |
| P17-3 | 정적 제목은 `generateMetadata` → `constructMetadata()` | 미적용 | 화면 15개 중 2개만 `metadata` | ③ 모든 화면 |
| P17-4 | 실시간 제목은 `useLiveTitle` 하나가 유일한 `document.title` 작성자 | 적용(해당 없음) | `document.title` → 0. 실시간 제목을 쓰는 화면 없음 | 도입 조건: 실시간 값을 탭에 올릴 화면이 생기면 P17 그대로. ③ 검사기가 `document.title =` 막음 |
| P17-5 | JSX `<title>` 금지(React 19 호이스팅) | 적용 | `<title` → `app/global-error.tsx:67`(루트 layout을 대신하는 자체 `<html>` — 메타데이터가 없는 자리라 유일한 제목), `rate-chart-plot.tsx:16·81`(SVG 안 접근성 이름) | ③ 검사기: SVG 안·global-error 밖 0 |
| P17-6 | 페이지가 `openGraph`를 리터럴로 직접 쓰지 않는다 | 부분 | 지금 루트에만 있음 | ③ 검사기 |
| P17-7 | `SITE_URL`에 기본값을 두지 않는다(운영 canonical이 로컬 주소가 됨) | 의도적으로 다름 | `shell/site/site-url.ts:5` `process.env.NEXT_PUBLIC_APP_URL ?? 'https://eatbid.net'`. 그런데 `NEXT_PUBLIC_APP_URL`은 저장소 어디서도 설정되지 않음(grep 0) → 늘 운영 주소. 이미지 하나를 dev·prod에 같이 올리므로(ADR 0080) 빌드 env로 환경별 주소를 굽는 방식 자체가 맞지 않음 | ③ 가이드 §4-4-1 규칙 1의 "코드 상수 운영 호스트"만 남긴다: env 읽기를 지우고 상수 하나로. 운영 아닌 호스트는 ③에서 noindex |
| P17-8 | preview·staging은 자동 `noindex` | 부분 | `proxy.ts:53` 공개 목록 밖 경로에 `x-robots-tag: noindex`. dev 호스트의 `/privacy`·`/terms`는 색인 허용 | 후속 — 운영은 Cloudflare 터널 뒤라 proxy가 받는 Host가 `eatbid.net`인지 아직 실측하지 않았다. 재지 않고 넣으면 운영 공개 화면까지 noindex가 될 수 있어 실측 뒤 따로 들인다 |
| P17-9 | `images`는 값이 있을 때만 펼친다(파일 기반 OG를 덮지 않게) | 적용 | 루트 메타에 `images` 키 없음 — `opengraph-image.tsx` 파일이 OG 그림 | ③ 함수에서도 지킴(시험) |
| P17-10 | `themeColor`는 metadata가 아니라 viewport | 적용 | `app/layout.tsx:47` | — |
| P17-11 | e2e: 이동 뒤 `document.title`이 그 화면 제목이고 `<title>` 요소가 1개 | 미적용 | 없음 | ③ |
| P17-12 | 실시간 값은 SSR 제목에 넣지 않는다 | 적용(해당 없음) | 실시간 제목 없음 | — |
| P17-13 | 제목은 공지 수단이 아니다(본문·`aria-live`에도) | 적용(해당 없음) | — | — |
| P17-14 | 동적 파비콘은 선택, 한 파일에서만 | 적용(해당 없음) | `link[rel~=icon]` 조작 0 | — |
| P17-15 | 언마운트 때 "이전 제목 복원" 금지 | 적용 | `document.title` 0 | ③ 검사기 |

### 4-3. 템플릿 §2-1 · §2-1-1 — 화면 종류·폭·셸

| # | 규칙 | 상태 | 증거 | 할 일 |
|---|---|---|---|---|
| T211-1 | 라우트 그룹이 렌더 방식과 화면 종류(폭·셸·머리·띠)를 소유 | 부분 | 그룹 넷: `(workspace)` 업무 셸, `(admin)` 운영 셸, `(auth)` 계정 셸, `(public)` 공개 셸 — 셸은 그룹이 소유. 폭은 아님 | ④ 폭은 P16-18 방식 |
| T211-2 | 그룹 이름 `(marketing)`·`(auth)`·`(app)`·`(app)/admin` | 의도적으로 다름(이름만) | 우리 이름 `(public)`·`(auth)`·`(workspace)`·`(admin)`이 같은 역할. 이름을 바꾸면 URL은 같지만 화면 폴더 전부가 움직임 | — |
| T211-3 | 화면 종류 A 모바일 흐름 / B 콘텐츠 / C 관리자·작업 / D 실시간·밀집 | 부분 | 종류 이름 없이 셸만. 로그인·설정(`(auth)`)은 `PageFrame` 없이 따로 그림(`login/page.tsx`·`setup/page.tsx`) | ④ `(auth)` 두 화면도 `narrow` 틀 |
| T211-4 | 종류가 바뀌는 곳은 다른 일로 넘어가는 곳에만, 같은 종류 쪽끼리 폭 같음 | 부분 | 업무 화면은 모두 1280 하나 | ④ 화면별 폭 표(아래 §5) |
| T211-5 | 셸: 머리 `sticky top-0`, 높이 숫자 안 적음(필요하면 `--header-h` 한 곳, `scroll-padding-top`·sticky `top`에서만) | 부분 | `top-bar.tsx` sticky. `--workspace-header-height: 69px` 한 곳. 본문 이동은 `scroll-mt-17`(main) — 변수 대신 숫자 단위 | ② `theme.css:9` 쓰지 않는 `--header-height`(옛 스타터) 지움. 머리 높이 변수를 `html`의 `scroll-padding-top`으로 올리는 일은 운영 틀(64px)과 업무 틀(69px)의 머리가 달라 변수 자리부터 정해야 해서 후속 |
| T211-6 | 가로 넘침 막기 셋: grid `minmax(0,1fr)`·flex `min-w-0`·세로 패널 `min-h-0`, 전역 `overflow-x-clip` | 부분 | `min-w-0` 셸·틀에 있음(`workspace-layout.css`·`page-frame.tsx`). 전역은 hidden | ② |
| T211-7 | 반응형 표시·숨김은 CSS, 부모 폭은 `@container` | 적용 | `@container` 3건(`work-board.tsx:18` 등) | ② 검사기 |
| T211-8 | 시험 폭 1366·1920·2560·3440·3840 + 폰 390, 수치 단언, 라우트 목록 자동 | 미적용 | P16-20 | ④ |
| T211-9 | 레이아웃 부품 `<NarrowPage>`·`<WidePage>`·`<FillPage>` 또는 `PageFrame variant`(기본값 없음), 슬롯 `header`·`band`·`aside` | 부분 | `PageFrame`·`PageHeader` 있음. variant 없음 | ④ |
| T211-10 | `(app)` 그룹에만 QueryClientProvider·세션 Provider | 의도적으로 다름 | `AppProviders`가 루트 layout에 있음(`app/layout.tsx:66`). 공개·로그인 화면도 같은 Query 캐시를 씀 | A2(#570) 범위 — 여기서는 기록만 |
| T211-11 | 서버 액션 쓰지 않음 | — | A2·B 범위 | — |

### 4-4. 템플릿 §4-4 — 에셋

| # | 규칙 | 상태 | 증거 | 할 일 |
|---|---|---|---|---|
| T44-1 | 파비콘 ico 32 + svg(다크는 SVG 안 media) | 부분 | `app/icon.svg` 있음, `favicon.ico` 없음 | ③ svg 안 다크 media 확인. ico는 옛 브라우저·북마크용 — 만들 수단(sharp 스크립트)이 저장소에 없음 → 후속 |
| T44-2 | 애플 터치 180 불투명 `app/apple-icon.png` | 적용 | `app/apple-icon.tsx`(코드로 그림) | — |
| T44-3 | manifest·PWA 아이콘은 PWA일 때만 | 적용 | `app/manifest.ts` `display: 'browser'`(PWA 아님, 이름·색 알림만) | — |
| T44-4 | OG 1200×630, alt 필수, 빌드 때 정적, 폰트 ttf/otf만 | 적용 | `app/opengraph-image.tsx` `alt`·`size` 있음, 한글을 그리지 않아 폰트 없음(주석) | — |
| T44-5 | 오류 화면 `not-found`·`error`·`global-error` | 적용 | `app/not-found.tsx`, `error.tsx` 13개, `global-error.tsx` | — |
| T44-6 | 빈 상태·오류 그림 하나의 캐릭터·SVG ≤10KB | 의도적으로 다름 | 상태 그림은 Fluent 묶음(`shared/ui/state-art.tsx`, 메모리 "상태 그림은 Fluent 유지" 12-09 사장님 결정) | — |
| T44-7 | 오류 화면 관행: 120–160px 정지 그림 + 가벼운 float(reduced-motion 끔), 관리자 오류는 글+다음 행동 | 부분 | `state-art.tsx` reduced-motion 확인은 #863에서 걷었다(사장님 결정: 움직임 줄이기 설정을 따르지 않음) | 기록만(상태 그림 범위는 #570 상태 메시지) |
| T44-8 | 아이콘은 종류마다 한 세트, 다른 패키지 import 금지 | 적용 | `@tabler/icons-react`를 `shared/ui` registry로만(`apps/web/AGENTS.md`). 가이드 기본은 lucide지만 "한 세트"가 규칙의 뜻 | 의도적으로 다름(세트 이름만) |
| T44-9 | 로고 SVG 마크·워드마크 손으로 | 부분 | `brand-link.tsx`·`admin-frame.tsx`는 네모(`bg-brand`) + 글자 | 후속 — 브랜드 결정 몫 |
| T44-10 | 라이선스 기록 `THIRD_PARTY.md` | 부분 | 글꼴은 파일 안 OFL(`app/layout.tsx:12` 주석), 기록 파일 없음 | 후속(D #573 출시 체크와 함께) |
| T44-11 | 그림 생성 재현(ComfyUI 워크플로 보관) | 해당 없음 | 지금 쓰는 그림은 Fluent·코드 생성 | — |

### 4-5. 템플릿 §4-4-1 — 메타데이터·canonical·탭 제목 배선

| # | 규칙 | 상태 | 증거 | 할 일 |
|---|---|---|---|---|
| T441-1 | `SITE_URL` 기본값 없음 + 운영 https + 허용 호스트 | 의도적으로 다름 | P17-7 | ③ 상수 하나 + 시험(https·호스트) |
| T441-2 | 루트와 모든 page가 `constructMetadata()` 하나 | 미적용 | P17-1·3 | ③ |
| T441-3 | canonical == og:url | 미적용 | `alternates.canonical` 없음(메타데이터 canonical grep → 0) | ③ 공개 화면(`/privacy`·`/terms`)에 `path`를 넘겨 canonical·og:url |
| T441-4 | smoke는 200이 아니라 호스트를 읽는다(canonical·og:url·og:image·sitemap `<loc>`) | 미적용 | 배포 뒤 확인(ADR 0086)은 D 범위 | D(#573)에 요청 댓글 |
| T441-5 | `siteConfig`가 URL의 유일한 출처, robots·sitemap도 같은 값 | 적용 | `robots.ts`·`sitemap.ts`가 `SITE_URL`·`INDEXABLE_SCREEN_PATHS` | — |
| T441-6 | 구조화 데이터 `<JsonLd>` 하나, next-seo 안 들임 | 해당 없음 | 공개 콘텐츠 화면 없음. 랜딩(#478)이 생기면 | 기록 — #478 세션에 알림 |
| T441-7 | 네이버·구글 소유확인은 `verification` | 미적용 | 0건 | 후속 — 출시 체크리스트(D) |
| T441-8 | 탭 제목 소유권 표(정적=서버, 실시간=훅, JSX title·직접 대입 금지) | 부분 | P17 | ③ |

### 4-6. 규칙-처음부터 R46 — 금지 패턴 게이트(레이아웃·메타 행) 및 닿는 R

| # | 규칙 | 상태 | 증거 | 할 일 |
|---|---|---|---|---|
| R46-1 | 페이지·화면 틀의 `max-w-*`·`w-[NNNpx]`·화면 배치용 `sm:`~`2xl:` | 부분 | P16-금1 | ④ |
| R46-2 | `h-screen`·`100vh`·`--vh`·`calc(100dvh-36px)`·vh/dvh 섞기 | 부분 | P16-금2 | ② |
| R46-3 | JS 화면 폭·높이 측정으로 표시 전환 | 적용 | P16-금3·4 | ② 검사기 |
| R46-4 | `document.title =` 직접 | 적용 | 0건 | ③ 검사기 |
| R46-5 | JSX `<title>` | 적용 | P17-5 | ③ 검사기 |
| R46-6 | 페이지 `openGraph:` 리터럴 | 부분 | P17-6 | ③ 검사기 |
| R46-7 | `userScalable:false`·`maximumScale:1`·`user-scalable=no` | 적용 | 0건 | ② 검사기 |
| R46-8 | 맨 `.catch(() => null)` 등 | — | A2(#570) 범위 | — |
| R46-9 | 맨 `fetch`·`ky`·`axios` | 적용 | `apps/web/AGENTS.md` "raw fetch는 `api/_transport`만", `global-fetch-analysis.mjs` | A2 범위 |
| R46-10 | 검사기 오류 문구에 "대신 쓸 것" | 적용 | `design-tokens.mjs` 문구들이 대신 쓸 것을 말함 | ②③④ 새 규칙도 같은 꼴 |
| R46-11 | 예외는 허용 목록 파일 하나 | 적용 | `folder-baseline.json` 하나(ADR 0075). 새 규칙은 옛 위반 0으로 시작해 목록을 넓히지 않음 | — |
| R19 | `suppressHydrationWarning` 금지(next-themes `<html>` 하나 예외) | 적용 | 1건 `app/layout.tsx:52` `<html>` | — |
| R20 | `<html lang="ko">`, 확대 금지 안 씀 | 적용 | `app/layout.tsx:52` | — |
| R24 | Pretendard 자기 도메인(`next/font/local`), swap | 적용 | `app/layout.tsx:15-20` | 동적 서브셋(약 2MB→400KB)은 원칙 §2-2 — 후속 측정 뒤 |
| R8 | `dangerouslySetInnerHTML`은 한 곳만 | 부분 | 1건 `app/layout.tsx:55`(명암 깜빡임 막는 inline script — 가이드 4-4-1 `<JsonLd>`와 같은 종류의 한정된 자리) | ② 검사기: 루트 layout 밖 0 |

### 4-7. CSS-최신-기능 · 원칙 §2 — CSS

| # | 규칙 | 상태 | 증거 | 할 일 |
|---|---|---|---|---|
| C-1 | 전역 한국어 줄바꿈 `body{word-break:keep-all;overflow-wrap:anywhere}` | 미적용 | `break-keep` 12건이 자리마다 손으로, 전역 없음 | ② `@layer base` body에 |
| C-2 | 제목 `text-balance`, 본문 `text-pretty` | 부분 | `text-balance` 3, `text-pretty` 9 — 자리마다 | ② `h1`~`h3` base에 `text-wrap: balance` |
| C-3 | `<br>`로 줄 위치 손으로 정하지 않음 | 적용 | `<br` 0 | ② 검사기 |
| C-4 | `color-scheme` 동기화 | 적용 | `ThemeProvider enableColorScheme`(`app/layout.tsx:64`) | — |
| C-5 | `dvh/svh`, `100vh`·`h-screen` 금지 | 부분 | P16-금2 | ② |
| C-6 | container query로 부모 폭 기준 | 적용 | 3건 | — |
| C-7 | `:has()`·subgrid·논리 속성 | 부분 | `has-[` 사용 중. 좌우 물리 속성 `mr-`·`ml-`·`pl-`·`pr-` 98건 | 후속 — 기계적 일괄 치환은 화면 차이 위험이 커 검사기로 새 것만 막을지 판단 필요. 이번엔 기록 |
| C-8 | `:user-invalid`·`accent-color` | 해당 없음 | 폼 검증 스타일은 A2(#570) | — |
| C-9 | `field-sizing-content` | 적용 | `shared/ui/textarea.tsx:11` | — |
| C-10 | 직접 쓴 CSS는 `@layer` 안 | 부분 | `globals.css` view-transition·keyframes·`@utility` 밖 — keyframes·`@utility`·의사 요소는 레이어 문제 없음. `theme.css:4` `body{}` 레이어 밖 | ② body 규칙을 지우며 해소 |
| C-11 | `outline-none` 뜻 바뀜(옛 동작은 `outline-hidden`) | 부분 | `outline-none` 33, `outline-hidden` 7 — shadcn 부품 다수 | 후속 — 초점 링 접근성 검토와 함께(A2·접근성) |
| C-12 | `transition: all` 금지 | 적용 | 0건(`badge.tsx:9`는 주석) | — |
| C-13 | Base UI 팝업 진입·퇴장은 `data-starting-style`·`data-ending-style` | 부분 | `data-open:animate-in`(tw-animate-css) — Base UI가 내는 `data-open` 속성이라 동작함 | 기록 — shadcn base-nova 기본 |
| C-14 | 스크롤 효과에 scroll 리스너·`useScroll` 금지 | 적용 | 0건 | — |
| C-15 | 높이 재는 JS 아코디언 금지 | 적용 | `scrollHeight` 0, `--accordion-panel-height` 사용(`globals.css`) | — |
| C-16 | 아직 쓰지 말 것(`if()`·`sibling-index`·`reading-flow`·scroll-state·`closedby`·`base-select`) | 적용 | 0건 | — |
| C-17 | 원칙 §2-1 토큰은 `@theme`에만, 손 hex 금지 | 적용 | `color-literal` 검사(`design-tokens.mjs`) | — |
| C-18 | 원칙 §2-3 변형은 `cva`, 임의값 경고 | 부분 | `cva` 5, 임의 폭·글자 검사 있음 | — |
| C-19 | 원칙 §2-8 레이아웃은 브라우저가 계산, 폭은 라우트 그룹 레이아웃 소유 | 부분 | P16 | ④ |
| C-20 | 원칙 §1 버튼 눌림 0.95–0.98·150ms | 의도적으로 다름(값만) | `pressable` 0.96·70ms(`globals.css`, #240 사장님 확정) | — |
| C-21 | 원칙 §1-1 모션 토큰, ease-in 없음 | 적용 | `styles/tokens/motion.css` — `--motion-easing-exit`는 퇴장용(가이드는 퇴장도 ease-out). 기록 | — |
| C-22 | 원칙 §1 로딩: 150–300ms 뒤에 띄우기 | — | A2(#570) 상태 메시지 범위 | — |

### 4-8. 구축기-eat-bid · onnuri 교훈 중 화면 뼈대에 닿는 것

| # | 교훈 | 상태 | 증거 | 할 일 |
|---|---|---|---|---|
| L-1 | 규칙은 문장이 아니라 검사기로(구축기 §5-3, onnuri §3-1) | 부분 | 폭 셋은 screen-system 문장에만 있고 코드·검사기 없음(§1) | ②③④ 모두 검사기 동반 |
| L-2 | 옛 위반은 줄어들기만 하는 목록 하나 | 적용 | ADR 0075 `folder-baseline.json` | 새 규칙은 0에서 시작 |
| L-3 | AI는 가장 가까운 예를 베낀다 → 모양을 똑같이(본보기) | 부분 | 본보기 `/work`(`apps/web/AGENTS.md`). 틀 prop이 생기면 본보기에도 폭을 적음 | ④ |
| L-4 | 곧 지울 화면은 옮기지 않는다 | 적용 | `apps/web/AGENTS.md` | ④는 옮기지 않고 틀 prop만 붙임 |

## 5. 단계 ④에서 화면마다 고를 폭(초안 — 디자인 리뷰에서 확정)

| 화면 | 주소 | 폭 | 까닭 |
|---|---|---|---|
| 결과(첫 화면) | `/today` | `wide` | 한눈 홈, 표·숫자 칸 |
| 넣을 공고 | `/work` | `wide` | 공고 목록 표 + 보조 패널 |
| 성적 | `/review` | `wide` | 달별 표 |
| 하한선 자리(분석) | `/floor` | `fill` | screen-system §4 "분석은 가용 폭 모두" |
| 공고 분석 | `/auctions/[auctionId]` | `fill` | 같음 |
| 학교 | `/organizations/[organizationId]` | `wide` | 기관 추이 표 |
| 로그인·첫 설정 | `/login`·`/setup` | `narrow` | 폼 |
| 이용약관·개인정보처리방침 | `/terms`·`/privacy` | `narrow` | 긴 글(문단은 안에서 `max-w-prose`) |
| 운영 홈·고객 목록 | `/admin`·`/admin/customers` | `wide` | 관리 표 |
| 고객 한 곳 | `/admin/customers/[workspaceId]` | `wide` | 상세 |
| 운영 설정 | `/admin/settings` | `narrow` | 폼 |

## 6. Accepted ADR과 부딪혀 보류하는 규칙

없다. 폭·메타데이터·CSS 규칙과 정면으로 부딪히는 Accepted ADR을 찾지 못했다(`docs/adr`에서 `container-page`·`max-w-page`·`폭`·`viewport`·`metadata` grep).
폭 결정의 근거는 제품 문서 `docs/product/screen-system.md` §4·§9.4(#240·#305)이고, 단계 ④가 그 문서를 같은 PR에서 고친다.
그래서 ADR 0107은 쓰지 않는다. "의도적으로 다름"으로 둔 줄(P16-7·P16-18·T211-2·T211-10·T44-6·T44-8·C-20·P17-7)은 모두 가이드의
목적을 다른 방법으로 이루거나 사장님이 이미 정한 값이다.

## 7. 다른 issue로 넘기는 것

- #570(A2): 토스트 배선(에러 토스트 자동 닫지 않기), 상태 메시지, `Providers` 자리(T211-10), `:user-invalid`, 로딩 지연 표시.
- #573(D): 배포 뒤 확인이 canonical·og 호스트를 읽게(T441-4), 소유확인 `verification`(T441-7), 라이선스 기록(T44-10).
- 랜딩 #478: 공개 첫 화면이 생기면 `constructMetadata({ path: '/' })`와 `INDEXABLE_SCREEN_PATHS`에 더하기, 구조화 데이터 `<JsonLd>`.
- 후속(issue 따로): 좌우 물리 속성 → 논리 속성(C-7), `outline-none` 초점 검토(C-11), 파비콘 ico(T44-1), 3사 실기기 확인(P16-22),
  Playwright WebKit·모바일 프로젝트(P16-21), 넓은 화면에서 열을 더하는 화면별 재배치(P16-4).

## 8. ④ 폭 정책 반영(2026-12-10, feat/569-width-policy)

위 표의 "④" 줄은 이 가지에서 아래처럼 바뀐다. 표의 상태 칸은 이 절이 덮는다.

| 줄 | 바뀐 상태 | 증거 |
|---|---|---|
| P16-2·T211-1(폭) | 적용 | `eatbid.css` `:root`의 `--container-narrow`(42rem, 2회차에 70rem에서 줄임)·`--container-wide`(110rem)·`--container-fill`(160rem), `--container-page` 삭제. `@theme`가 아니라 `:root`라 Tailwind 스캔 범위와 상관없이 늘 있다 |
| P16-3·P16-17 | 의도적으로 다름 | `workspace-layout.css` — 머리·바닥글 안쪽과 `[data-page-frame]`은 전폭이고, 틀은 상한 하나짜리 한 줄 grid라 머리 줄과 내용이 같은 상한에서 왼쪽(로고 x)에 붙는다. 가이드 A안의 가운데 정렬을 쓰지 않는 까닭은 아래 실사용 리뷰 1회차 표 |
| P16-16 | 적용 | `PageFrame`의 `width: PageWidth` 필수 prop(기본값 없음). 화면 20곳이 §5 초안대로 고름 |
| P16-6·P16-20·T211-8 | 부분 | `e2e/layout-width.spec.ts` 1366·1920·2560·3440·3840에서 틀 한 자리·종류별 내용 폭 = min(상한, 틀 안쪽)·내용 폭 ≤3·제목 x 하나·가로 넘침 0. 라우트는 `app/`을 읽지 않고 폭 종류마다 고른 여덟 화면 고정 목록(운영 화면은 다른 셸이라 뺌), 폰 390은 후속 |
| P16-금1·R46-1 | 적용 | `layout-shell.mjs` `frame-hand-width` — page·layout·`*-frame` 파일의 `max-w-*`(`max-w-prose` 제외)·`mx-auto`·`w-[Npx]`. 지금 위반 0이라 기준 목록 없이 시작 |
| P16-금9 | 적용 | 폭 e2e + 화면 확인 폭 1024·1366·1920·2560 |
| §5 `(auth)` narrow | 의도적으로 다름 | 로그인은 화면 틀이 아니라 카드 한 덩이라 가운데 카드로 둔다. `/setup`은 걷을 화면이라 옮기지 않는다(ADR 0075) |

## 9. ⑤ 토스트 자리 반영(2026-12-10, feat/569-toast-placement)

- `shared/ui/sonner.tsx` `position='top-center'` → `'bottom-center'`. #570이 #570 issue 댓글로 동의했다(자리는 A1, `notify.ts`·`query-client.ts`는 #570).
- screen-system §9.4 "알림" 줄에 자리를 적었다. 띄우는 때·지속 시간·실패 토스트를 닫지 않는 규칙은 #570 몫이라 이 가지에서 건드리지 않는다.

### 독립 리뷰(정확성) 1회차 반영

| 지적 | 처리 |
|---|---|
| 화면이 `openGraph`를 새로 내면 루트 파일 그림(`opengraph-image`)이 사라짐(막음) | 고침 — 업무·운영·로그인 화면은 제목만 내 루트 카드를 물려받고, 공개 화면(`path`)만 카드를 새로 지으며 `SHARE_IMAGE`를 직접 적는다. 루트는 `constructRootMetadata()`. e2e가 `/privacy`·`/auctions/…`의 `og:image`를 단언 |
| 폭 e2e가 상한이 사라져도 통과 | 고침 — 종류별 기대 폭 단언 |
| 전역 `overflow-wrap: anywhere`가 최소 폭을 바꿔 표·칩이 숫자 중간에서 꺾임 | 고침 — `break-word`. 가이드 CSS §2(4)의 `anywhere`와 다른 점은 이 까닭(의도적으로 다름) |
| 검사기가 `overscroll-y-none`·style 객체·리터럴 metadata·단축 `openGraph`를 놓침 | 고침 — 정규식·style 객체 속성 검사, `page-metadata-bypass` 규칙 |
| 좁은 자식(`max-w-read`)이 홀로 가운데로 뜸 | 고침 — grid 이름 줄 방식 |
| 폭 토큰이 Tailwind 스캐너의 우연에 기댐, 별도 컴파일 파일의 층 순서 | 고침 — `:root` 선언, `workspace-layout.css`에 `@layer` 순서 한 줄 |
| `cn.ts`의 없는 `page`, 검사 메시지 중복 | 고침 |
| 공고·학교 탭 제목이 모두 같음 | 후속 — `generateMetadata`로 학교·공고 이름을 쓰려면 Cache Components 아래 메타데이터 읽기 경계(ADR 0028)를 따로 정해야 한다. P17-4 줄에 남긴다 |
| 아래 시트와 토스트가 겹칠 수 있음 | 확인 — `side='bottom'` 시트 사용처 0 |

### 독립 리뷰(실사용 화면·소리 내 읽기) 1회차 반영

| 지적 | 막음 | 처리 |
|---|---|---|
| 내용만 가운데로 가고 제목은 왼쪽 끝이라 두 덩이로 갈라짐(이용약관 1366 약 90px·2560 약 690px, 결과 1920 48px, 성적 탭·검색이 표에서 멀어짐) | 막음 | 고침 — 머리 줄과 내용이 같은 상한에서 왼쪽(로고 x)에 붙는다. P16-3·P16-17은 **의도적으로 다름**: 가이드 A안의 가운데 정렬은 셸 전폭 흰 판이 둘을 묶어 줄 때 맞는 꼴이고 eatbid에는 그 판이 없다. 불변식(틀 한 자리·제목 x 하나·내용 폭 셋 이하)은 그대로이고 e2e가 로고 x = 제목 x를 더 본다. 흰 판을 깔아 가운데로 보내는 안(리뷰 대안 B)은 시각 문법 변경이라 후속 |
| 공고 상세가 fill이라 정의 목록 칸이 600px씩 벌어짐, 심화 분석 차트가 2560에서 축 글자까지 커짐 | 막지 않음 | 한때 `wide`로 고쳤으나 2회차에서 되돌림(아래) |
| 결과 1024에서 표의 `공고` 칸이 0폭 | 막지 않음 | 원래 있던 결함 — `table-fixed`에 고정 열 합이 1024를 넘는다. 1024에서는 이전 판도 틀 폭이 같다. 결과 화면 후속 |
| 본문 `text-wrap: pretty` | 막지 않음 | 보류 — 긴 표·숫자 칸의 줄바꿈 비용을 재지 않고 전역에 걸지 않는다. 글 화면(약관)을 다시 볼 때 |
| 첫 화면 제목의 긴 줄표(—), 설명의 "보여 줘요"·처음 보는 사람이 모르는 "eatbid 값" | 고침 | `eatbid - 학교급식 입찰 기록`(배달의민족 "배달의민족 - 배달팁 무료 배민클럽" 꼴), `학교급식 공고의 투찰가와 개찰 결과를 한곳에서 확인해요.`(토스증권 "더 큰 화면으로, 더 자세하게 거래해요." 꼴, 소리 내 읽기 2회차가 "eaT 급식 공고마다"·"넣을 값"에서 걸린다고 짚어 다시 씀, 3회차가 "봐요"보다 "확인해요"가 흔하다고 해 고침). manifest 설명도 같은 상수를 읽는다 |
| 근거 칸이 실제 문장이 아님("주식 골라보기 \| 토스증권"은 실제로 "토스증권 \| 주식 골라보기") | 고침 | 화면 이름 앞 꼴의 실제 예: 카카오뱅크 "자유적금 \| 카카오뱅크", 무신사 "… 베스트셀러 \| 무신사"(2026-12-10 열어 확인) |

### 독립 리뷰(실사용 화면) 2회차 반영 — 새 리뷰어

| 지적 | 막음 | 처리 |
|---|---|---|
| 심화 분석·공고 상세를 `wide`로 막은 것이 screen-system §4 「전체 폭과 전역 배치」(2026-09-14 사용자 재확인, "공고 분석은 최대 폭 제한 없이 가용 폭을 모두")와 부딪침 | 막음 | 고침 — 둘 다 `fill`로 되돌림. 사용자 결정을 이 가지가 뒤집지 않는다. 2560에서 차트 글자가 커지는 것은 차트 확대 방식 탓이라 후속(차트 글자 고정 px) |
| 약관 본문은 `max-w-prose`에서 멈추는데 시행일은 `narrow` 1120 끝에 서서 1366에서 약 460px 떠 있음 | 막지 않음 | 고침 — `narrow`를 42rem(672)로 줄임. 한글 40자 남짓이 한 줄인 읽는 폭이고 운영 설정(안에서 `max-w-read`)도 그 안에 든다 |
| 약관이 2560에서 왼쪽에 붙어 오른쪽이 빔 | 막지 않음 | 위 고침으로 함께 줄어듦. 글 화면만 가운데로 보내는 예외는 제목 x 원칙과 부딪쳐 두지 않음(리뷰어 동의) |
| 목록 행(넣을 공고·성적·결과)이 1920·2560에서 이름과 숫자 사이가 900~1,200px | 막지 않음 | 후속 — 화면별 열 배치(숫자 칸 당기기·행 구분선) 몫이라 각 화면 재설계에서. P16-4 "넓은 화면에서 열을 더하는 화면별 재배치"와 같은 줄 |
| 2560 업무 화면 오른쪽 약 770px 바탕 | 막지 않음 | 그대로 — 남는 폭은 보조 패널 → 칸 더하기 순서(screen-system §4) |
| 심화 분석 1024에서 축 글자 9~10px | 막지 않음 | 원래 있던 결함, 위 차트 글자 후속과 같이 |
| 결과 1024 `공고` 칸 접힘 | 막지 않음 | 원래 있던 결함(1회차와 같음) |
| `eatbid.css`·`workspace-layout.css`·`admin-shell.tsx` 주석이 "가운데 정렬"로 낡음 | 막지 않음 | 고침 |
| `[data-page-frame]` 규칙이 `@layer` 밖이라 화면 className의 grid 칸을 말없이 이김 | 막지 않음 | 고침 — `@layer components` 안으로 |


### main 받기 — 랜딩(#478) 병합 뒤 맞춤(총괄 승인)

랜딩이 먼저 main에 들어와 A1 검사기·폭 정책과 부딪쳤다. 랜딩 세션은 끝났으므로 총괄 승인으로 이 가지들이 맞췄다. 문구는 하나도 바꾸지 않았다.

| 부딪친 곳 | 가지 | 처리 |
|---|---|---|
| 표제 `<br>` 4곳(`manual-line-break`) | ② | 검사기에서 `(landing)` 경로의 표제 요소(h1~h3·`LandingTitle`) 안만 뺀다. 표시용 큰 제목은 줄 위치를 디자이너가 정하는 관례다. 랜딩 본문과 업무 화면은 그대로 검사(시험 한 건) |
| `(landing)/page.tsx`의 객체 메타데이터(`metadata-literal`), 루트 공유 그림 잃음 | ③ | `constructMetadata`에 `absoluteTitle`을 더하고 랜딩이 그 함수를 부른다. canonical과 공유 그림이 다시 붙는다(`login-gate.spec.ts`) |
| `PageFrame` `width` 필수, 위 머리 전폭 → 랜딩이 왼쪽 끝으로 늘어남 | ④ | `PublicShell align='center'`와 `--container-landing`(1280)으로 랜딩만 머리·틀·바닥글을 가운데 한 폭에 세운다. 1366·1920에서 운영 랜딩과 같은 모양(스크린샷 대조). 구역마다 창 폭 띠가 있어 가이드 A안이 맞는 조건이다 |
