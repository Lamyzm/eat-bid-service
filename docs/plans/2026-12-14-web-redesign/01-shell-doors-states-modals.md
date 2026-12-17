# 1. 앱 껍데기 · 문 화면 · 상태판 · 공통 모달

[목차로](README.md) · 와이어: `Main`·`Login`·`Signup`·`PassWaiting`·`Welcome`·`NotFound`·`States`·`Modal`·`LoginBg`
(모두 12-13 사장님 확인, 고해상도 대기).

이 절이 먼저인 까닭: 모든 화면이 이 틀·상태 꼴·모달 꼴을 쓴다. 화면 조각은 이 절의 조각(S1~S4)이 병합된 뒤에 시작한다.

## 1.1 앱 껍데기(위 머리·메뉴·폭)

**자료.** 껍데기 자체의 새 operation은 없다. 메뉴는 정적, 계정 자리는 지금 `ApplicationShell`이 상위 layout에서 받는 serializable view(세션·이용권 상태)
그대로다. 머리 검색(학교·업체·지역·공고번호)은 고객용 검색 operation이 지금 없어(#321·#677은 운영자 `searchOperatorFirms`만 남김) 새 `search`를 둔다(§[06](06-details.md) 6.4).

**웹.**
- `shell/layout/nav-config.ts`가 메뉴의 정본이다. 메뉴 넷(`결과`·`넣을 공고`·`성적`·`심화 분석`)은 그대로이고, 지도 항목은 처음부터 없다.
  주소는 화면 조각이 다 선 뒤 조각 N1이 한 번에 바꾼다(결과 `/results`, 넣을 공고 `/work`, 심화 분석 `/analysis` — §[07](07-slices-and-docs.md)).
- 폭 셋은 `src/styles/themes/eatbid.css` 토큰과 `workspace-layout.css` 한 곳만 고친다.
  - `--container-fill`: 2560 → **상한 없음**(`none`). fill 화면은 칸을 더해 넓은 폭을 쓴다(1366 한 칸 → 1920 둘 → 2560 셋 → 3440+ 넷).
    글 한 줄·표 한 줄은 칸 안에서 길이를 지킨다(문장 640~960px, 그림 칸 상한 1600).
  - `--container-wide` 1760, `--container-narrow` 672 그대로.
  - 화면 배정: fill = 공고 상세·학교 상세·업체 상세·심화 분석 셋 탭·지역 상세 / wide = 넣을 공고·결과·성적·진행·업체 찾기 /
    narrow = 로그인·가입·대기·첫 화면·확장 안내.
  - 칸 늘리기는 화면마다 CSS container query(`@container`)로 한다. JS로 창 폭을 재지 않는다(CLS 0, server render 그대로).
- 시험: `e2e/layout-width.spec.ts`의 fill 기대값(2560에서 멈춤)을 "창 끝까지"로 바꾼다. 3840에서 fill 화면의 칸 수도 잰다.
- 순서: 폭 표를 고치는 문서 조각(P3, `screen-system.md` §4)이 fill 코드 조각(S1)보다 먼저 병합된다. 거꾸로면 문서와 `layout-width` 시험이 어긋난 채 main에 남는다.

**라이브러리.** 새 의존성 없음. shadcn `navigation-menu`는 쓰지 않는다(링크 넷이라 `<nav>` + `aria-current`로 충분).
계정 메뉴는 이미 있는 `dropdown-menu`.

## 1.2 문 화면 — 로그인 · 가입 · 이용권 없음 · 첫 화면 · 404

| 화면 | route(지금) | 폭 | 자료 | 바뀌는 것 |
|---|---|---|---|---|
| 로그인 | `(auth)/login` | narrow 카드 | 없음(Google OAuth 시작은 지금 그대로) | 가운데 카드 + 뒷배경 (라) 은은한 파랑 그라데이션 + 👋 그림 |
| 가입 · 사업장 넣기 | `(auth)/setup` → 새 `(auth)/signup` | narrow | 사업자번호 여러 개 등록, 상호 찾기(`firm.unobserved`) — 지금 setup의 operation 재사용 | 여러 줄 붙여 넣기, 줄마다 `기록 찾음/기록 없음`, 전화번호(선택) |
| 이용권 없음 | 지금 계정 화면의 `value.pass-waiting` 블록 | narrow | 운영 설정의 계좌·문의 번호(지금 operation) | 🤝 그림, 라벨과 값만, 작은 단추 둘(사업장 보기·크롬 확장) |
| 첫 화면(처음 한 번) | 새 `(workspace)/welcome` | narrow | 사업장 수·오늘 넣을 공고 수(넣을 공고 operation의 건수), 확장 연결 여부 | 🎉, 다음 할 일 하나 |
| 404 | `app/not-found.tsx`·각 group `not-found.tsx` | narrow | 없음 | 🧐, `뒤로`(기록 있을 때만)·`결과로 가기` |

> 2026-12-18 바뀜(§[10](10-next-batch.md) 10.2): `이용권 없음`은 따로 문 화면을 짓지 않고 `내 계정` 준비 순서의 이용권 줄이 맡는다. 계좌 줄은 PDR-0017 결정 9로 빠졌다.

- **첫 화면을 한 번만 보이는 사실**은 사용자 작성 상태라 `app.principal` 행에 `welcomed_at`(Temporal Instant, nullable)을 둔다 — `app` 사용자 표(`authUser`)는
  Better Auth가 모양을 소유하므로 거기에 열을 더하지 않는다. 브라우저 저장소에
  두면 다른 PC에서 다시 뜬다. 새 operation 하나(`account.markWelcomed`, `POST /v1/account/welcome`, 204 / 401 Problem)를 더한다.
- 가입 화면은 지금 `/setup`을 걷고 새로 짓는다(apps/web AGENTS: 걷을 화면은 옮기지 않고 지운다). 사업장 등록 operation은 그대로 쓴다.
- **그림:** 문 화면 넷과 404만 움직이는 Fluent(MIT, `microsoft/fluentui-emoji-animated` 공식 파일)를 128~200px WebP로 줄여 이미 있는 `apps/web/public/states/`에
  둔다. 상태 진입 때 `src`를 주고, 오기 전에는 같은 그림 정지판. 멈춤 단추는 오른쪽 아래. 움직임 줄이기 설정은 따르지 않는다(사장님 12-12).
  MIT 고지문은 이미 있는 `public/states/LICENSE-fluentui-emoji.txt`를 쓴다. 그림 열쇠(`ArtKey`)는 `packages/state-words/src/art.ts`가 소유하므로
  열쇠 `welcome`은 거기에 더하고, `shared/ui/state-art.tsx`는 열쇠 → 파일만 잇는다.
- 무늬(점 격자 + 별)는 쓰지 않고 뒷배경은 (라) 하나로 통일한다(12-13 확정).

## 1.3 상태판 — 한 꼴로 모든 화면이 쓴다

apps/web AGENTS "화면 상태" 표를 그대로 쓰고 아래만 정한다.

| 갈래 | 부품(있음/새로) | 규칙 |
|---|---|---|
| 첫 읽기 | `Skeleton`(있음) + 화면마다 `XxxScreenSkeleton` | 머리는 바로, 칸마다 실제 줄 수·열 폭 그대로 회색. 10초 넘으면 그 칸만 `cell.read-failed`. 화면 전체 스피너 없음 |
| 누른 뒤 기다림 | `LoadingButton`(있음) | 단추 폭 그대로 작은 돌기, 10초 넘으면 단추 아래 한 줄 `cell.save-failed` |
| 칸 실패 | `ReadFailure`(있음, `@/shared/ui/empty-state`) | 그 칸만, `다시 시도`는 그 칸만 다시 받는다 |
| 빈 칸 | `EmptyState`(있음) | 한 줄 + 할 일 있을 때만 단추. 같은 그림을 두 상태에 쓰지 않음 |
| 전체 화면 | `StatePage`(있음) + 새 `maintenance`·`sign-in` | 404·`page.failed`·`page.offline`·`page.maintenance`·`page.sign-in` |
| 토스트 | `notify.ts`(있음, Base UI Toast) | 사라져도 되는 결과만(`저장했어요`). 실패·할 일은 토스트로 내지 않음 |

- **점선 칸 = 경계 하나.** 와이어의 주황 점선(따로 불러옴·따로 실패) 하나가 구현의 `<Suspense fallback>` 하나 + 칸 오류 경계 하나다.
  칸 오류 경계는 새 client 부품 `shared/ui/section-boundary.tsx`(react `ErrorBoundary` 직접 구현 — `react-error-boundary` 의존성은 들이지 않는다)
  가 `block.read-failed`를 그리고 `다시 시도`에서 `router.refresh()` 또는 그 칸의 query `refetch`를 부른다.
  예상된 실패(404·403·이용권 없음)는 경계가 아니라 로더 union이 맡는다(AGENTS "화면 상태").
- **빈 곳 둘을 잇는다.** `page.maintenance`와 `page.sign-in`은 상태 사전(`packages/state-words`)에 글·그림 열쇠가 이미 있고 화면에서 쓰는 곳이 없다.
  `page.sign-in`은 세션이 끝났을 때 말없이 `/login`으로 보내는 대신 전체 화면.
  `page.sign-in`은 API 401 Problem을 transport가 받으면 화면 전체 상태로 바꾼다. 점검은 runtime config 플래그 하나로 켜고(배포 없이) 끝나는 시각을 싣는다.
- **`unknown` 상태.** 값이 모르면 `모름`, 칸 전체를 모르면 `–`(ui-words 원칙 4). 결과 칩의 `결과 모름`, 명단 대기, 50건 미만 `–`는 모두
  로더 union의 갈래이고 빈 상태와 섞지 않는다.
- **권한 없음.** `block.forbidden`(403). 이용권 없는 계정은 `내 계정`만 열리므로 일 화면에서 403을 만날 일은 세션·소유 문제뿐이다.
- state-words §6의 낡은 줄(채워진 셋)을 고친다(문서 조각 P3).

## 1.4 공통 모달 네 꼴

| 꼴 | 부품 | 규칙 |
|---|---|---|
| ① 확인 | shadcn `AlertDialog`(있음) | 바깥 눌러도 안 닫힘, Esc는 닫기. 되돌릴 수 없는 일만 주 단추 빨강 |
| ② 입력 | shadcn `Dialog`(있음) + TanStack Form + shadcn `Field` | 칸 셋까지. 실패는 칸 아래 한 줄 |
| ③ 긴 내용 | `Dialog` + 높이 한도(`100dvh − 48px`) + 본문만 스크롤 | 머리·바닥 고정. #900을 이 꼴로 공용에서 푼다 |
| 400 폭 | shadcn `Drawer`(Base UI drawer, 있음) 아래 방향 | 같은 머리·본문·바닥. 폭으로만 고른다 |
| ④ 크게 보기 | `Dialog` 화면 꽉 채움(가장자리 16px), 폭과 상관없이 가운데 판 | 화면 안 그림을 크게 보고 무거운 도구(가로 확대·기간)를 여기만 둔다. 띠와 범례는 화면 안 그림과 같은 부품이고 띠 끝 `작게 보기`가 닫는다(screen-system §9.6). 주소에 열림 상태를 실어 공유·뒤로 가기로 닫는다. 확대 중 Esc는 확대부터 푼다(#998) |

- 공용 틀은 새 부품 `shared/ui/app-dialog.tsx` 하나다: `variant: 'confirm' | 'form' | 'long' | 'expand'`, 폭 400 아래에서 `Drawer`로 바꿔 그린다
  (`useMediaQuery` 대신 CSS로 둘 다 그리면 초점 덫이 둘이 되므로, 열 때 한 번 `matchMedia`로 고른다).
- 단추는 아래에 반씩, 주 단추 오른쪽, 머리 X 없음. 옆에서 미는 `Sheet`는 모달 대신 쓰지 않는다.
- 새 꼴이 필요하면 이 표를 먼저 고친다. 지금 `dialog.tsx`를 바로 쓰는 자리(해지·넣을 지역·운영자 메모·함께 넣은 공고)를 이 틀로 옮기는 것은 S3 조각이다.

## 1.5 조각

| 조각 | 내용 | owned path | 앞 | 병렬 | 시험 |
|---|---|---|---|---|---|
| S1 껍데기·폭 | fill 상한 없음, container query 기준, 위 머리 K1 겉모양, 폭 시험 | `apps/web/src/shell/layout/{workspace-layout.css,top-bar*,main-menu*}`, `apps/web/src/styles/themes/eatbid.css`의 `--container-*` 줄만, `e2e/layout-width.spec.ts` | P3, T0(`eatbid.css` 차례) | S2·S3와 병렬 | layout-width 5폭 |
| S2 상태판 | `section-boundary`, `page.maintenance`·`page.sign-in`, 401 → 전체 화면, state-art `welcome` | `shared/ui/{section-boundary,state-page,state-art}*`, `api/_transport/**`(401 갈래만), `packages/state-words/src` | — | S1·S3와 병렬 | 단위(경계·union), e2e 401 |
| S3 공통 모달 | `app-dialog` 세 꼴 + Drawer, 지금 쓰는 자리 옮김, #900 닫음 | `shared/ui/app-dialog*`, 모달 쓰는 자리 | — | S1·S2와 병렬 | 1366×768 해지 창, 400 시트, 초점 |
| S4 문 화면 | 로그인·가입·이용권 없음·첫 화면·404, Fluent 그림 파일, `welcomed_at` | `app/(auth)/**`, `app/(workspace)/welcome/**`, `app/not-found.tsx`, `apps/web/public/states/**`, `packages/db`(열 하나), account 모듈 | S2 | 화면 조각과 병렬 | e2e 가입 흐름, 그림 진입 불러오기 |
