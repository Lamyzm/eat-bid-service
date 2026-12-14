# 9. 컴포넌트 분해 — 규칙·shadcn 대응·직접 만드는 부품·공용 경계

[목차로](README.md) · 화면별 트리는 [09-components-screens.md](09-components-screens.md). 원천: 핵심 화면 아홉(공유 노트 `core9/*.html`, 12-14 사장님 확인),
`.agents/skills/eatbid-component-design`(네 층), apps/web AGENTS(ADR 0075 폴더 꼴·300줄·entity 조건), 사장님 12-14 "god 컴포넌트 안 되도록 설계 먼저, shadcn 쓸 수 있는 건 다 쓰고".

화면 조각(W2·R2·A3·A4·A5·D2·D4·F2)과 공용(K0·E1)은 **이 두 파일의 트리대로** 짓는다. 트리에 없는 파일을 더하거나 둘을 하나로 합칠 때는 PR 본문에 까닭을 적는다.

## 9.1 나누는 규칙

1. **파일 하나 = 바뀌는 까닭 하나.** 네 층(component-design 3절) 중 하나에만 속한다.

   | 층 | 폴더 | 들 수 있는 것 | 들 수 없는 것 |
   |---|---|---|---|
   | ① 순수 판단 | `utils/present-*.ts` 등 | 응답 → 표시 모델 `{kind}` union, 정렬·묶음·배치 계산 | React, fetch, 날짜 `now` |
   | ② 좁은 hook·읽기 | `hooks/use-*.ts`, `remotes/*-queries.ts`, 로더 `load-*.ts` | 조회 하나, 폴링 하나, 주소 상태 하나 | JSX, 판정 |
   | ③ 그리기 | `components/*.tsx` | 받은 표시 모델·콜백으로 그리기, 그 자리 UI 상태(열림·펼침·hover) | 조회, mutation, 판정 |
   | ④ 조립 | 화면 `_components/*-screen.tsx`, 일 폴더 뿌리 | 어느 읽기를 어느 칸에, 칸 사이 잇기 | 판정(보이면 ①로) |

2. **세 가지를 한 파일에 두지 않는다**: 자료 읽기 · 상태 · 여러 칸 그리기. 둘이 모이면 나눈다. ④ 조립은 칸 그리기를 **자식 컴포넌트에 맡기고** slot으로만 놓는다.
3. **예상 줄 수**: ③ 120줄 안, ④ 80줄 안, ① 150줄 안. 넘을 것 같으면 트리에서 먼저 쪼갠다(AGENTS 18의 300줄은 마지막 경계지 목표가 아니다).
4. **god hook 금지**: `use<화면>Model` 하나가 화면 상태를 다 돌려주지 않는다. 흐름마다 hook 하나(조건 상태·사업장 고름·폴링·hover 따로).
5. **server가 기본**이다. client 잎은 트리에 `C`로 표시한 것만 — 브라우저 상태(펼침·hover·조건 판·사업장 고름·폴링)가 있는 잎. 링크뿐이면 server.
6. **주소 상태**(nuqs)는 화면 `_utils/<화면>-search.ts` 하나가 parser를 소유하고, 읽는 hook은 일마다 따로(`use-period.ts`, `use-business.ts`).
7. **같은 자료를 두 번 그리지 않는다.** 시안의 이중 그리기(표 + 좁은 폭 두 줄 목록, 공고 상세 2400 넘을 때 탭 안 + 옆 판)는 DOM 하나로 바꾼다:
   - 표 → 좁은 폭: 같은 `<table>`에서 `@container` 질의로 선택 열을 숨기고 첫 칸에 둘째 줄(`TableCellSub`, K0의 Table 갈래)을 보인다.
   - 공고 상세 낙찰 업체 판(사장님 12-14 "시안대로"): `낙찰 업체`·`자주 넣는 업체` 칸은 **한 번만 그리고 놓는 자리만 바꾼다.**
     좁으면 `지난 낙찰 | 낙찰 업체` 탭 자리(탭이 `낙찰 업체`일 때만 보임), 넓으면(2400, `@container`) 셋째 칸(시안 3840 꼴)에 늘 보이고 탭 줄의 `낙찰 업체` 탭은 숨긴다.
     - 칸은 Base UI `Tabs.Panel`이 아니라 제 제목을 가진 `section`이다. 넓을 때 탭이 사라져도 역할이 어긋나지 않고, 좁을 때는 `낙찰 업체` 탭이 `aria-controls`로 이 칸을 가리킨다.
     - 보이고 숨김은 CSS가 정한다: 공고 상세 grid 틀의 `data-view`(지난 낙찰·낙찰 업체)와 `@container` 질의. 그래서 첫 그리기부터 자리가 맞고 흔들림이 없다.
     - 탭이 `낙찰 업체`인 채 넓어지면 `지난 낙찰`로 돌린다. `use-past-view` hook이 `?view`(nuqs)를 쥐고, 같은 틀 폭을 재는 ResizeObserver가 2400을 넘는 순간 `past`로 바꾼다(주소도 replace).
8. **SVG 그림은 문자열로 만들지 않는다**(시안은 문자열). 그림 하나 = ④ `<이름>-plot.tsx`(C, 60줄 안: `plot-frame` 안에 층을 놓고 hover 상태를 `use-plot-hover`로 쥠) + ③ 층 파일(`-dots`·`-labels`·`-axis`, 각 60줄 안) + ① `present-<이름>.ts`(좌표). 9.7~9.13의 `*-plot`·`*-scatter`·`round-band`는 모두 이 꼴로 나뉜다.
9. **표 안에서는 `Collapsible`을 쓰지 않는다** — Base UI Collapsible 틀은 `div`라 `<table>`을 깨뜨린다. 표의 `모두 보기`·하한미달 펼침은 `useState` 하나 + `aria-expanded` 단추 + 줄 `slice`. `Collapsible`은 표 밖 목록에만.
10. **entity는 다른 entity를 부르지 않는다**(`entity-cross-import`). 여러 entity를 함께 쓰는 자리(사업장 고르기 줄의 `전국 값` 표지, 열린 공고 줄의 값·학교 이름, 낙찰 업체 목록의 업체 이름)는 그 entity가 slot(`ReactNode` props)으로 받고 화면 ④가 채운다.

## 9.2 shadcn 대응표 (시안의 모든 누르는 것·판·목록·표지·팁·탭·펼침·입력)

shadcn 사본은 `apps/web/src/shared/ui/*`(base-nova, Base UI). 겉모양은 갈래(variant)로 더하고 새 부품을 만들지 않는다(§8.4).

| 시안 요소(kit 클래스) | 쓰는 화면 | shadcn 부품 · 갈래 |
|---|---|---|
| 판 `.panel` + 판 머리 `.ph`(`.ttl2` + `.sub` + 오른쪽 링크) | 모두 | `Card`(갈래 `kit`: 반경 12·고리 그림자) + `CardHeader`·`CardTitle`·`CardDescription`·`CardAction`·`CardContent` |
| 답 상자 `.hero`·`.today`·`.ans`(회색 면 반경 16) | work·result·firm-search·analysis | `Card` 갈래 `summary`(`bg-surface`, 반경 16) 안에 `AnswerNumber`(§9.3) |
| 단추 `.btn`·`.btn.pri`·큰 단추 `.cta` | 모두 | `Button` 갈래 `md`·`cta`, 색 `secondary`·`default` |
| 링크 꼴 단추·`.lnk`(작은 회색 링크) | 모두 | `Button variant="link"` + `render={<Link/>}` |
| 조건 단추 `.cond > .chip.on` + 조건 판 `.cond-pop` | notice·work·result·analysis·region·school·firm-search | `Popover` + `PopoverTrigger render={<Button variant="chip"/>}` + `condition-panel`(K0, 아래) |
| 조건 판 안 라디오·체크 줄 `KIT.opt`(이름 + 건수, 0건 줄 막음) | 위와 같음 | `RadioGroup`·`Checkbox` + `Field`·`Label`(줄 40) — 묶음 머리는 `FieldSet`·`FieldLegend` |
| 결과 칩 줄 `.chips > .chip[aria-pressed]`(하나 고름) | result·firm(묶음 칩) | 기존 `ChoiceChips`(`RadioGroup` 위) |
| 범례 토글 `.legend button[aria-pressed]` | notice·school·analysis·region | `Toggle` 갈래 `legend`(꺼지면 취소선) |
| 멈춤 단추 `#pause`(아이콘만) | work·result·오늘 수집 | `Toggle`(고정 이름 `자동 반영 멈춤` + `aria-pressed`, 팁 글만 바뀜) + `Tooltip` |
| `새 N건 · 맨 위로` 칩 `.newb` | work·result·오늘 수집 | `Button variant="chip"` 갈래 `brand` |
| 주소 탭 `.tabs`(내 공고 \| 내 지역 다른 공고, 심화 분석 세 탭, 달 탭) | result·analysis | `link-tabs`(§9.3) — 주소를 바꾸는 탭이라 Base UI `Tabs`(패널 전환)가 아니다 |
| 화면 안 탭 `.tabs.sm`(지난 낙찰 \| 낙찰 업체, 기간 12달 \| 2년, 전체 \| 낙찰만) | notice-pre·firm | `Tabs` + `TabsList` 갈래 `sm`(28) + `TabsTrigger`; `?view=`는 nuqs로 `value` |
| 사업장 고르기 `.pick` + `.plist`(값 받는 곳 + `값 안 받는 곳 N곳` 접힘) | notice-pre·analysis·region·school | `Popover` + `PopoverTrigger render={<Button/>}` 안에 `RadioGroup`(값 받는 곳, 사업장 10곳 안팎이라 입력 거름 없음) + 그 아래 `Collapsible`(값 안 받는 곳, 고를 수 없는 줄이라 라디오 밖) — entity `business-picker`(K0). listbox 안에 접는 단추를 두면 방향키·낭독이 깨져서 `Select`·`Combobox`를 쓰지 않는다 |
| `N건 모두 보기 / 접기` `.more` | notice·school·region·firm·result | 표: `Button variant="secondary" size="md"` + `aria-expanded` + 줄 `slice`(규칙 9). 표 밖 목록: `Collapsible`. result의 `30줄 더 보기`는 다음 쪽 읽기라 `Button`만 |
| `다른 사업장 N곳`·`안 넣음 N곳` 펼침 / 명단 `하한미달 N곳 보기` | notice-pre·notice-post | 목록은 `Collapsible` / 명단은 표 안이라 `Button` + `aria-expanded`(규칙 9) |
| 표 `.tbl`(줄 40·머리 36·hover 반경 8) | 모두 | `Table` 갈래 `kit` + 첫 칸 둘째 줄 `TableCellSub` · 정렬·열 고르기가 있으면 `DataTable` |
| 표 묶음 머리 줄(하한선 나눔 `tr.cut`, `tr.g` rowgroup, `tr.grp`) | notice-post·analysis 전국·firm-search | `TableRow` 갈래 `group`(`th scope="rowgroup"`) |
| 두 줄 목록 `.wl`·`.ol`·`.rl2`(줄 52) | notice·analysis·region·school·firm | `Item`·`ItemContent`·`ItemTitle`·`ItemDescription`·`ItemActions`. 줄 전체가 링크이고 안에 다른 링크가 있으면 제목 링크에 `after:inset-0` 덮개를 두고 안쪽 링크를 위로 올린다(링크 속 링크 금지) |
| 표지 `.badge`(전국 값·내 사업장·명단 대기·이 공고) | 거의 모두 | `Badge` 갈래 `kit`(회색 20) |
| 남은 시간 `.due`·`.due.soon` | notice-pre·work | 글(`text-label`, 30분 안 `text-caution`) — 부품 없음, 문장은 `number-format` |
| hover 팁 `.tip`(그림 위) | 그림 모두 | `Tooltip`(controlled `open`) — K0이 사본 `TooltipContent`에 `anchor` prop(Base UI 1.7 Positioner의 `VirtualElement`)을 더한다. 팁 글은 키보드로 닿지 않으므로 같은 값이 그림 아래 숨은 요약 문단이나 옆 표에 있어야 한다 |
| `title`로 붙인 까닭(마감 시각·품목 전체·말줄임 이름·`값 안 받는 곳` 까닭) | work·notice·result | `Tooltip` + 숨은 글(`sr-only`) — `title` 속성만으로 두지 않는다 |
| 학교·업체 이름 hover 요약 | result·work·notice | `HoverCard` + 열 때만 부르는 query |
| 빈 상태 `.empty`·유찰 상태 블록·찾은 업체 없음·하루 한도 | result·school·notice-post·firm-search·region | apps/web AGENTS가 정한 기존 `EmptyState`·`ReadFailure`(`empty-state.tsx`, 공식 `Empty` 조각 위 — 판 크기 유지). 새 빈 화면 꼴을 따로 만들지 않는다 |
| 대기 막대 `.sk`·`.skl`(명단 대기·찾는 중) | notice-post·firm-search | `Skeleton`(같은 높이) |
| 찾기 칸 `form.find`(입력 + 찾기) | firm-search | `Field` + `InputGroup`(`InputGroupInput` + `InputGroupButton`) |
| 위 메뉴 검색 칸 | 모두 | `Popover` + `Command`(S1 자리, F2 동작) |
| 빵부스러기 `.crumb` | region | `Breadcrumb` |
| 뒤로 `.back` | notice·school·firm | 기존 `back-button.tsx` |
| 계정·도움말 | 모두 | 지금 `shell/layout/top-bar` 그대로 |
| 모달(해지 등, 시안 밖) | — | S3 `app-dialog`(`AlertDialog`·`Dialog`·`Drawer`) |
| 품목 비율 막대 `.bars`(업체 상세) | firm | `Progress`(값 = 비율, 글은 옆에) |
| 사실 묶음 `dl.facts`·요약 상자 `dl.sum` | notice·school·firm·region·analysis | 없음 → `fact-list`·`stat-strip`(§9.3) |

**설치할 shadcn 부품: 없다.** 필요한 것(Card·Button·Popover·RadioGroup·Checkbox·Field·Toggle·Tabs·Collapsible·Table·Item·Badge·Tooltip·HoverCard·Empty·Skeleton·InputGroup·Command·Breadcrumb·Progress)이 모두 이미 있다.
shadcn `chart`(Recharts)는 들이지 않는다 — 그림은 ADR 0058(ECharts)·0117(inline SVG)이 정했다.

## 9.3 직접 만드는 부품 — shadcn에 없는 것만 (이 목록 밖은 만들지 않는다)

| 부품 | 자리 | shadcn에 없는 까닭 |
|---|---|---|
| `link-tabs` | `shared/ui/link-tabs.tsx` | shadcn Tabs는 같은 화면 패널 전환(`role=tablist`)이다. 주소를 바꾸는 탭은 `<nav>` + 링크 + `aria-current`라야 뒤로 가기·새 탭이 맞다 |
| `condition-panel` | `shared/ui/condition-panel.tsx` (+ `condition-row.tsx`) | shadcn에 "줄마다 바꾸면 남는 건수 + 0건 줄 막음 + 판 아래 뜻 한 줄" 꼴이 없다. Popover·RadioGroup·Checkbox·Field를 조합만 한다 |
| `answer-number` | `shared/ui/answer-number.tsx` | 화면에 하나뿐인 32px 숫자 + 단위 + 비었을 때 `–`·까닭 한 줄. shadcn에 숫자 표시 부품이 없다 |
| `fact-list`·`stat-strip` | `shared/ui/fact-list.tsx`·`stat-strip.tsx` | `dl`의 `dt`/`dd` 쌍 배치(칸 사이 선, auto-fit). shadcn에 정의 목록 부품이 없다 |
| `plot-frame`·`plot-tooltip` | `shared/ui/plot/` | 폭을 재는 SVG 틀과, 가장 가까운 점에 붙는 팁. shadcn chart는 Recharts라 쓰지 않는다(ADR 0058·0117) |
| `row-mark` | `entities/row-mark` | 줄 앞 모양 일곱(16px SVG + 숨은 낱말). 도메인 상태 모양이라 아이콘 세트에 없다 |
| `bid-value-cell` | `entities/bid-value-cell` | 서버 셀 union과 1:1인 값 칸(값·계산 전·`–`·전국 값 표지·까닭). 도메인 표시 |
| `floor-plot` | `entities/floor-plot` | 하한선 대비 축·하한미달 면·가운데 점선·범위 밖 건수 글 — 점 그림·분포가 함께 쓰는 도메인 그림 층 |
| `sido-map` | `analysis/(tabs)/_components/` | 시도 17칸 도형(@svg-maps/south-korea)과 파랑 다섯 단계 범례. 지도 부품 없음. 전국·오늘 수집이 같은 화면 route `(tabs)` 아래라 entity로 올리지 않는다 |
| `live-list` | `capabilities/live-intake` | 줄이 끼어도 아래가 밀리지 않는(transform, CLS 0) 묶음 목록. shadcn Table은 줄 끼움 움직임이 없다 |
| 화면 사사 그림 | 각 화면 `_<일>/components` | 한 줄 점 그림(공고 상세 개찰 뒤), 지난 낙찰 점 그림(공고 상세·학교 — `floor-plot` 층을 조합), 산점도(학교), 회차 띠(오늘 수집), 넣은 값 점 그림(업체), 마감 시각 막대(넣을 공고 — 누르면 묶음으로 가는 링크 막대). 한 화면 전용 도메인 그림 |

ECharts는 셋이 쓴다: `entities/area-distribution`(E1), 지역 상세 `month-chart`, 업체 상세 `firm-month-bars`(달 막대지만 선·낙찰 숫자 줄이 달라 갈라질 것이라 합치지 않음). 모두 client 잎에서 `echarts/core` 필요한 것만 dynamic import. ECharts 분포의 하한미달 면·하한선 자리는 `floor-plot`의 ① `floor-scale`이 낸 값을 그대로 받아 SVG 그림과 같은 기준을 쓴다.

## 9.4 공용과 화면 사사의 경계

**올림 조건은 하나 — 두 화면 이상이 실제로 쓴다**(apps/web AGENTS). 같은 주소 묶음 안(예: `analysis/` 아래 세 탭과 지역 상세)의 공유는 그 segment의 `_components`로 두고 entity로 올리지 않는다.

| 공용 | 층 | 쓰는 화면 | 조각 |
|---|---|---|---|
| `shared/ui`: `link-tabs`·`condition-panel`·`answer-number`·`fact-list`·`stat-strip`·`plot/` + shadcn 갈래 | primitive(도메인 모름) | 모두 | K0 |
| `entities/row-mark` | 도메인 표시 | work·result·notice·school | K0 |
| `entities/business-picker` | 도메인 표시 + 고름 상태(C) | notice-pre·analysis·region·school (work·result는 조건 판 안 줄로 고름) | K0 |
| `entities/bid-value-cell` | 도메인 표시 | work·notice·result·school·analysis·region | E1 |
| `entities/area-distribution` | 도메인 그림(C, ECharts) | analysis 내 지역·region·notice-post | E1 |
| `entities/floor-plot` | 도메인 그림 층 | notice-pre·notice-post·school·analysis·region | E1 |
| `entities/party-name` | 학교·업체 이름 링크(검정 굵게) + `내 사업장` 표지 + HoverCard | 거의 모두 | E1 |
| `entities/organization-bidders` | 낙찰 업체·자주 넣는 업체 목록 | notice-pre·school | D2(먼저 짓는 쪽) |
| `entities/open-notice` | 열린 공고 두 줄 줄 | analysis 내 지역·지역 상세(`analysis/`는 layout뿐이라 사사 폴더를 나눠 쓸 수 없다) | A3 |
| `shared/lib/analysis-search.ts` | 기간·사업장·지역·시도 주소 parser(도메인 낱말 없는 nuqs parser) | 심화 분석 세 탭·지역 상세(`analysis/`는 layout뿐이라 사사 `_utils`를 나눠 쓸 수 없다. `routing/`은 다른 화면으로 가는 주소 builder 자리라 두지 않는다) | A3 |
| (올리지 않음) `analysis/(tabs)/_components/sido-map` | 도메인 그림 | analysis 전국·오늘 수집 — 둘 다 화면 route `(tabs)` 아래 | A3 |
| `capabilities/live-intake` | 독립 의도(즉시 반영·멈춤) | work·result·오늘 수집 | L2 |

**올리지 않는 것**(되풀이지만 갈라질 것 — 중복 허용): 내 성적 판(school·region, 열·고름이 다름), 학교 상세의 열린 공고 줄(3열이라 `open-notice`와 다름),
같은 날 공고(`auctions/` 안에서만), 사실 상자 칸 구성, 머리 띠 내용(화면마다 facts가 다름 — 틀은 `Card` 없는 `header` + `fact-list`).
옛 entity(`rate-chart`·`floor-line`·`bid-figure`·`market-pick-record`)는 새 화면이 쓰지 않으며, 옛 화면(`/today`·`/floor`)을 지우는 조각(R2·A3)이 쓰는 곳이 남지 않으면 함께 지운다.

## 9.5 S2·S3와 맞는지 (12-14 진행 중 가지 `feat/915-s2-state-boards`·`feat/916-s3-app-dialog`를 읽음)

- S2(상태판): `section-boundary.tsx`가 칸 실패를 `ReadFailure`(공식 `Empty` 위)로 그린다 — 이 파일의 빈 상태 규칙과 맞다. 화면은 칸마다 `SectionBoundary` 하나를 쓴다.
- S3(모달): `app-dialog.tsx`가 shadcn 사본 `dialog.tsx`·`drawer.tsx` 조각을 조합하고 확인 꼴을 `alertdialog`로 낸다 — 맞다. 이 계획의 화면은 새 모달을 쓰지 않는다.
- 어긋남 없음. 두 가지가 병합된 뒤 이 표를 다시 보지 않아도 된다.
