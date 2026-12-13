# 8. 테마와 부품 — 최종 부품판(K1+K2)을 web 테마·shadcn에 넣기

[목차로](README.md) · 원천: 최종 치수표 `kit/final/measure.md`·`kit/final/kit.css`(디자인 세션 공유 노트, 12-14), 부품판 게시본
https://claude.ai/artifact/Q7SA2xfdaGSgvxAjdikZ2k, **T0 값의 원천은 핵심 화면 아홉의 사본 `core9/kit.css`**(원본에 대비 고침·지도 파랑을 더한 것, 사장님 12-14 확인), 시험판 `n2.html`(공고 상세)·`w2.html`(넣을 공고)·`l3.html`(오늘 수집), 결정 `kit/06-decision.md`·`07-review.md`.

나머지 화면은 HTML 시안을 새로 그리지 않는다. **구조는 와이어·고해상도 시안에서, 겉모양은 모두 이 부품판에서** 가져온다. 옛 고해상도의 색·칩·글 양은 따르지 않는다.
그래서 테마 토큰이 구현 조각의 **첫 칸(T0)**이다 — 화면 조각은 모두 T0 뒤다.

## 8.1 넣는 자리 — 테마 파일 하나

- 값의 원천은 지금처럼 `apps/web/src/styles/themes/eatbid.css` 하나다(screen-system §9.4, 테마 파일이 둘이면 architecture:check 실패).
  `kit.css`를 그대로 들이지 않는다 — 시안용 바탕 규칙(`*{min-width:0}`, `.mock` 틀, 클래스 꼴)은 화면 코드가 아니다. **값만** 옮긴다.
- 층은 셋 그대로: 원색 `--eb-*`(밝게·어둡게) → shadcn 별칭(`--background`·`--primary` …) → Tailwind `@theme` 이름(`bg-*`·`text-*`·`rounded-*`·`h-*`).
  화면·부품은 셋째 층 이름만 쓴다(`text-[13px]`·`h-[40px]` 금지 검사는 그대로).
- kit에는 어두운 화면 값이 없다. 새 원색마다 `.dark` 값을 T0에서 함께 정하고 `text-contrast.test.ts`가 둘 다 잰다(디자인 세션에 한 번 보임).

## 8.2 대응표

**색** — 같은 값이 이미 있으면 이름만 잇는다.

| kit | 값 | 테마 원색 | Tailwind 이름 | 비고 |
|---|---|---|---|---|
| `--ink`·`--ink2`·`--ink3` | #191f28·#4e5968·#66717d | `--eb-ink-1/2/3`(같은 값) | `text-ink-1/2/3` | 있음 |
| `--ink4` | #8b95a1 | 새 `--eb-ink-4` | `fill-ink-4`·`stroke-ink-4`만 | **글자 금지**(대비 2.9). `text-ink-4`를 만들지 않는다 |
| `--ink5` | #b0b8c1 | 새 `--eb-ink-5` | `fill-ink-5`만 | 글자 금지 |
| `--map1..5` (core9) | #cfe2fd·#94c0f8·#5a9bf2·#2a74e6·#1450b8 | 새 `--eb-map-1..5` | `fill-map-1..5` | 파랑 한 색 밝기 순(사장님 12-14 "지도는 파란색으로"). 0건·표본 없음은 `fill-press`. 원본의 회색 단계는 버림 |
| `--line`·`--press`·`--bg`·`--panel` | #e5e8eb·#f2f4f6·#f9fafb·#fff | `--eb-line`·`--eb-press`·`--eb-surface`·`--eb-panel` | 있음 | |
| `--line2` | #d1d6db | 새 `--eb-line-2` | `bg-line-2`·`stroke-line-2` | 막대·그림 기준선 |
| `--brand`·`--brand-t`·`--brand-w` | #1f6fe5·#1b64da·#e8f3ff | `--eb-brand`·`-strong`·`-weak` | 있음 | eatbid 값과 누르는 것만 |
| `--brand-w2` | #d6e8ff | 새 `--eb-brand-weak-2` | `bg-brand-weak-2` | 걸린 칩 hover |
| `--danger-t` (core9) | #c8202d | `--eb-danger`(같은 값) | `text-danger` | 빨강 글자·표지 글 |
| `--danger`·`--danger-w` | #de2b39·#fdeced | 새 `--eb-danger-mark`·`--eb-danger-weak` | `fill-/stroke-danger-mark`, `bg-danger-weak` | #de2b39는 그림 선·줄 앞 모양·늦음 점만(§8.3) |
| `--soon` (core9) | #8a5300 | `--eb-caution`(같은 값) | `text-caution` | 30분 안 남은 시간. 원본 #b25e09는 버림(§8.3) |

**글자** — kit 단계는 13·14·17·24·32(12 이하·16 금지). 지금 테마는 14·17·24·32이고 `text-body`가 17이다.

| kit 쓰임 | 크기/굵기 | Tailwind 이름 |
|---|---|---|
| 표 머리·표 이름·표 숫자·보조·칩·작은 탭·링크 | 13 / 400·500·600 | 새 `text-table`(13, 줄 1.43) |
| 본문·단추·메뉴·큰 탭·소제목 `.ttl2` | 14 / 400·600·700 | `text-label`(14) |
| 칸 제목 `.ttl` | 17 / 700 | `text-body`(17) — 이름만 다르게 읽힘, T0에서 별칭 `text-heading` |
| 둘째 큰 숫자 | 24 / 700 | `text-title` |
| 답 숫자(화면에 하나) | 32 / 700 | `text-value` |

- `text-body`의 뜻을 17 → 14로 **바꾸지 않는다**. 옛 화면(성적·진행)이 아직 17 본문을 쓰므로 뜻을 바꾸면 이 계획 밖 화면이 한꺼번에 흔들린다.
  새 화면은 본문에 `text-label`을, 칸 제목에 `text-heading`을 쓰고, 마지막 옛 화면을 다시 지을 때 `text-body` 이름을 걷는다(ADR 0075 꼴 줄어드는 목록).
- 굵기 400~700만(kit). 지금 규칙의 "800까지"는 T1 글자 규칙 문서에서 700으로 줄인다(§8.5).

**모양·크기**

| kit | 값 | Tailwind 이름 | 지금 |
|---|---|---|---|
| `--row` / `--row-h` / 두 줄 목록 / 묶음 머리 / 구분 줄 | 40 / 36 / 52 / 44 / 36 | `h-row`·`h-row-head`·`h-row-2`·`h-row-group` (`--spacing-*`) | 없음 |
| `--cell-x` / `--cell-first` | 8 / 12 | `px-cell`·`pl-cell-first` | 없음 |
| `--chip-h`·`--chip-r`·`--chip-px` | 28·7·8 | `h-chip`·`rounded-chip`·`px-chip` | `rounded-chip` 8 → **7로 바꿈**(1px, 옛 화면 영향 미미) |
| `--nav-h`·`--nav-r`·`--nav-px` | 36·9·12 | `h-nav`·`rounded-nav`·`px-nav` | 새 |
| `--badge-*` | 20·5·4 | `h-badge`·`rounded-badge`·`px-badge` | 새(글은 13) |
| `--row-r` / 사업장 고르기 | 8 | `rounded-row` | 새 |
| `--panel-r` / `--sum-r` | 12 / 16 | `rounded-panel` / `rounded-summary` | `rounded-panel` 16 → **12로 바꿈**, 16은 `rounded-summary` |
| 큰 단추 CTA / 보통 단추 | 48·10 / 36·9 | Button `size="cta"`·`size="md"` | 지금 Button 기본 48·17 굵게 — 옛 크기는 남기고 새 크기 둘을 더함 |
| `--gap` | 12 | `gap-panel`·`p-panel-edge` | 새 |
| `--ring` / `--float` | 판 테두리 그림자 / 떠 있는 판 | `shadow-panel` / `shadow-float` | `--eb-shadow-float` 값을 kit 값으로 |
| 초점 고리 | 2px brand, 바깥 2, 반경 6 | 공통 `:focus-visible` 한 곳 | 지금 `ring-3 ring/50` — 공용 부품에서 kit 꼴로 |
| 시도 단추 / 팁 | 32·6 / 반경 10, 안쪽 8/10 | 화면 사사(지도) / `Tooltip` 갈래 | |

## 8.3 대비 충돌 — 그대로 들이면 지금 검사가 깨진다

`text-contrast.test.ts`는 글자 색이 흰 판·지면·눌림 회색 위 4.5:1을 넘는지 잰다(#305). kit 값 둘이 넘지 못한다:

| 값 | 흰 판 | 지면 #f9fafb | 눌림 #f2f4f6 | 옅은 빨강 #fdeced |
|---|---|---|---|---|
| kit `--danger` #de2b39 | 4.66 | **4.46** | **4.22** | **4.08** |
| 지금 `--eb-danger` #c8202d | 5.68 | 5.43 | 5.15 | 4.97 |
| kit `--soon` #b25e09 | 4.67 | **4.47** | **4.23** | — |
| 지금 `--eb-caution` #8a5300 | 6.33 | 6.06 | 5.74 | — |

- **정함(core9가 같은 값으로 고쳐 사장님 확인): 글자는 지금 값(#c8202d·#8a5300)을 쓴다.** 하한미달 글이 hover 줄(`--press`) 위에 오고 `수집 늦음`은 옅은 빨강 바탕 위라 kit 값은 실제 자리에서 미달이다.
  kit의 #de2b39는 그림 선·줄 앞 모양(비글자, 3:1 기준)에만 `--eb-danger-mark`로 둔다. 뜻(하한미달·위험 둘만, 호박은 남은 시간 30분)은 kit 그대로.
- 원본 `kit/final`의 고침은 `screen-system.md` §9.3 부품판 문단이 소유한다(이 PR). 원본 파일은 공유 노트라 고치지 않고, T0은 `core9/kit.css`만 본다.

## 8.4 shadcn 부품에 넣는 법

shadcn 부품은 저장소의 사본(`apps/web/src/shared/ui/*`, base-nova)이라 고쳐 쓴다. **새 부품을 만들기 전에 사본에 갈래(variant)를 더한다**(메모 "shadcn 기본 도입").

| kit 부품 | shadcn 사본 | 바꿈 |
|---|---|---|
| 표(줄 40·머리 36·hover 양 끝 반경 8·줄 사이 1px) | `table.tsx` + `data-table` | `density="kit"` 갈래 하나. 옛 표는 그대로 |
| 조건 단추·칩 / 걸린 칩 | `button.tsx` `variant="chip"` + `aria-pressed` 대신 글 | 28·7·13/600, 걸림 `bg-brand-weak text-brand-strong` |
| 조건 판 | `popover.tsx` + 새 `shared/ui/condition-panel` | 줄 40, 묶음 머리 32, 최대 높이 min(420, 100vh−220), 판 아래 뜻 줄(§8.6) |
| 큰 탭 36 / 작은 탭 28 | 주소 탭은 `<nav>` 링크(§4.1), 화면 안 보기 전환만 `tabs.tsx` `size="sm"` | 고른 것 `bg-press` 알약 |
| 표지 | `badge.tsx` `variant="kit"` | 20·5·4, 글 13 |
| 사업장 고르기 | `combobox` 위 entity `business-picker` | 40·1px 선·반경 8 |
| 팁 | `tooltip.tsx`·`hover-card.tsx` | 반경 10, `shadow-float` |
| 빈 화면·불러오는 중·오류 | `EmptyState`·`Skeleton`·`ReadFailure` | 판 크기·줄 수 유지(흔들림 0), 막대 `bg-press` |
| 줄 앞 모양 일곱 | 없음 → `entities/row-mark` | `kit/final/final.js`의 `KIT.GL` path를 옮김. 16px·선 1.5, 숨은 낱말로 읽음, 파랑 안 씀, `win`은 내 사업장이 딴 줄만 |

- 글꼴: 부품판 첫 불러오기 CLS 0.0008은 웹 글꼴 교체 때문이다. 지금 root layout의 `next/font`(저장소 Pretendard)에 `adjustFontFallback`과 preload를 켜 0으로 만든다 — T0에서 확인.
- 숫자·시각 표기(§`measure.md` "숫자·시각 표기")는 `shared/lib/number-format.ts`에 갈래로 더한다: %는 소수 셋, %p는 부호와 U+2212, 원은 정확히,
  남은 시간 세 꼴. 만 원 줄임은 조건 범위 글에만.

## 8.5 조각 T0·K0

| 조각 | 내용 | owned path | 앞 | 병렬 | 시험 |
|---|---|---|---|---|---|
| **T0 테마 토큰** (첫 조각) | `core9/kit.css` 값으로 §8.2 대응표 전부를 `eatbid.css`에(밝게·어둡게), §8.3 대비 결정, `next/font` CLS, `number-format` 갈래 | `apps/web/src/styles/themes/eatbid.css`, `apps/web/src/styles/tokens/**`, `apps/web/src/app/layout.tsx`(글꼴 옵션만), `apps/web/src/shared/lib/number-format*`, `apps/web/src/shell/theme/text-contrast.test.ts` | P4(T1 글자 규칙·토큰표 문서) | 서버·데이터 조각과 병렬 | 대비 시험(새 색 모두·두 테마), 토큰 검사(`lint:web-boundaries`), 글꼴 CLS 0 |
| K0 공용 부품 | §8.4 표의 shadcn 갈래, `condition-panel`, `row-mark`, `business-picker` 올림 | `apps/web/src/shared/ui/{table,data-table,button,badge,popover,tooltip,hover-card,condition-panel}*`, `apps/web/src/entities/{row-mark,business-picker}/**` | T0 | S2·S3와 병렬 | 부품 단위, 부품 화면 4폭 스크린샷(§8.7 검사) |

- S1(껍데기·폭)도 `eatbid.css`의 `--container-*`를 만지므로 T0 뒤로 간다(§7.3 lane).

## 8.6 조건 판 숫자의 뜻은 화면마다 다르다

kit 리뷰 판정(`07-review.md`)이 정했다 — **판의 꼴이 숫자 뜻을 정한다**:

| 화면 | 판 꼴 | 칸 옆 숫자 | 판 아래 한 줄 |
|---|---|---|---|
| 공고 상세(지난 낙찰 판, §6.1)·지역 상세·학교 상세 지난 공고 판 | 한 줄 목록(기간 라디오 + 켜고 끄는 거름, 모두 AND) | **그 칸을 바꾸면 남는 건수** | `숫자는 바꾸면 남는 건수` |
| 넣을 공고(§3.2 ②) | 세 칸 묶음(묶음 안 여럿 고름 OR, 묶음 사이 AND) | **다른 묶음 조건 아래 그 칸에 걸리는 공고 수** | `숫자는 그 칸에 걸리는 공고` |

- 서버 계약도 둘로 갈린다: 넣을 공고 `getMyBidBoardFacets`는 축마다 "그 축만 뺀 나머지 조건"으로 센다(§3.2, 지금 설계 그대로). 공고·지역·학교의
  조건 건수는 "이 칸 하나를 뒤집었을 때 남는 수"라 응답 줄마다 `ifToggled` 건수를 싣는다(§5.6 `getAreaSummary.facets`, §6.1). 화면이 두 숫자를 서로 바꿔 계산하지 않는다.
- 막는 규칙은 하나: **누르면 목록이 0건이 되는 칸만 막는다**(`disabled` + 글·건수 `text-ink-3`). 0건이어도 눌러서 목록이 줄지 않는 칸(넣을 공고의 공고 없는 사업장)은 막지 않는다.
- 이 차이는 PDR-0032 결정 13으로 정했고 핵심 화면 아홉(12-14 사장님 확인)이 그대로 그렸다.

## 8.7 부품판 기계 검사(`kit/check-kit.mjs`)를 시험으로 옮길지

검사 여섯(넘침·콘솔 오류·금지 낱말·초록·32 개수·고객 흔적) 중 지금 저장소가 이미 하는 것과 겹치는 것을 빼고 옮긴다:

| 검사 | 지금 | 판단 |
|---|---|---|
| 4폭(1366·1920·3840·400) 가로 넘침 | `layout-width.spec.ts`가 주소별로 잼 | 그대로 둠. 새 주소는 N1이 `ROUTES`에 |
| 콘솔 오류 | e2e마다 따로 | **옮김**: `e2e/support/screen-checks.ts`에 `collectConsoleErrors(page)` — 화면 e2e가 공통으로 붙임 |
| 금지 낱말 | `pnpm copy:lint`(정적, `web-copy/policy.mjs`) | 정적 검사로 충분. kit 목록 중 사전에 없는 것(`실시간`·`참고용`·`공고 적음`·`순위`·`점수`)을 사전에 더할지는 P3 `ui-words.md` 조각이 정한다. `추천`은 제품 낱말(추천 투찰가, AGENTS 8)이라 금지하지 않는다 |
| 초록 | 초록 클래스 금지 lint(정적) | **옮김**: 계산된 색으로 재는 실행 검사를 `screen-checks.ts`에 — 토큰을 거쳐 들어오는 초록(차트 라이브러리 기본 색 등)은 정적 검사가 못 잡는다 |
| 32 글자 하나 | 없음 | **옮김**: `expectOneAnswerNumber(page)` — 화면마다 32px 글자 덩이 하나(부품 화면 제외) |
| 고객 흔적 | 없음 | 옮기지 않음 — 실명은 보이고(§6, 12-10 결정) 고객 배정만 숨기는 것은 서버 응답 계약 시험이 지킨다 |

- 옮기는 조각은 K0(공통 helper 처음 씀)이고, 화면 조각마다 4폭에서 부른다. 스크립트 자체(공유 노트의 시안 서버용)는 저장소에 들이지 않는다.
