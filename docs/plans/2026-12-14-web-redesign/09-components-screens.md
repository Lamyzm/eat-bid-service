# 9(이어서). 화면별 컴포넌트 트리

[목차로](README.md) · 규칙·shadcn 대응·직접 만드는 부품은 [09-components.md](09-components.md).

읽는 법: 한 줄 = 파일 하나. `층`은 ①순수 판단 ②hook·읽기 ③그리기 ④조립. `S`/`C` = server/client. `상태`는 그 파일이 쥐는 UI 상태(— = 없음). 줄 수는 예상.
props 자료형 이름은 ① 표시 모델이 내보내는 이름이다(`…View`). 시험은 원본 곁(①은 bun 단위, ③·④는 화면 e2e).
**윗 route의 사사 폴더는 그 route가 화면(`page.tsx`)일 때만 아래 화면이 쓴다**(`route-private` 규칙). 그래서 `analysis/`처럼 layout뿐인 route가 탭과 지역 상세에 함께 줄 것은 entity나 `shared/lib`으로 간다. 반대로 `analysis/(tabs)`는 화면이라 그 `_components`를 전국·오늘 수집 탭이 함께 쓴다.

## 9.6 공용 (K0 #913 · E1 #920 · L2 #918)

```text
파일                                              층 S/C 상태          줄  책임 · props
shared/ui/link-tabs.tsx                           ③ S   —             50  주소 탭(<nav>+Link+aria-current) · items: {href,label,current}[], size
shared/ui/condition-panel.tsx                     ③ C   열림          90  조건 판 틀(Popover 내용·묶음·뜻 한 줄) · groups: ConditionGroup[], layout:'list'|'columns', footer
shared/ui/condition-row.tsx                       ③ C   —             50  라디오/체크 한 줄 + 건수 + 0건 막음 · row: ConditionRow, onChange
shared/ui/answer-number.tsx                       ③ S   —             40  32 숫자 + 단위, 비면 `–`와 까닭 · value: AnswerNumberView
shared/ui/fact-list.tsx · stat-strip.tsx          ③ S   —          30·40  dl 쌍 / 요약 상자 칸 · items: {term,detail}[]
shared/ui/plot/plot-frame.tsx                     ③ C   폭            50  폭을 재고 viewBox를 주는 SVG 틀 · children(width)
shared/ui/plot/plot-tooltip.tsx                   ③ C   —             40  가상 점에 붙는 Tooltip(사본 TooltipContent의 anchor) · point, children
shared/ui/plot/use-plot-hover.ts                  ②                    30  pointer → 가장 가까운 점 하나(그림마다 hover 상태 한 곳)
shared/ui/plot/{scale,nearest-point}.ts           ①          60·40  선형·로그 눈금, 가장 가까운 점
shadcn 갈래(K0)                                       Card kit/summary · Button chip/cta/md · Badge kit · Table kit + TableRow group + TableCellSub · Toggle legend · TabsList sm · TooltipContent anchor
entities/row-mark/components/row-mark.tsx         ③ S   —             60  줄 앞 모양 일곱 + 숨은 낱말 · kind: RowMarkKind
entities/business-picker/components/business-picker.tsx ③ C 열림      90  Popover + RadioGroup(값 받는 곳) + Collapsible(값 안 받는 곳) · options: BusinessOptionView[], value, onChange, trailing(slot: 줄 오른쪽 값·표지)
entities/business-picker/utils/present-business-options.ts ①           60  사업장 → 받음/전국 값/안 받음 묶음·까닭
entities/bid-value-cell/components/bid-value-cell.tsx ③ S —           70  셀 union 갈래마다 그리기 · cell: BidValueCellView, size:'hero'|'row'|'inline'
entities/bid-value-cell/components/national-value-badge.tsx ③ S —     30  `전국 값` Badge + 까닭(title·숨은 글·아래 줄) · reason
entities/bid-value-cell/utils/present-bid-value.ts ①                  80  서버 셀 → 글·색 이름·까닭(갈래 더하거나 합치지 않음)
entities/bid-value-cell/__fixtures__/long-business-names.ts            20  긴 실명 10곳 fixture
entities/area-distribution/components/area-distribution.tsx ③ C hover 90  ECharts 분포(dynamic import) · bins: DistributionView, marks
entities/area-distribution/utils/distribution-option.ts ①            100  표시 모델 → ECharts option
entities/floor-plot/components/{floor-axis,under-band,median-line,overflow-note}.tsx ③ S — 30~50  하한선 대비 축·하한미달 면·가운데 점선·범위 밖 건수 글
entities/floor-plot/utils/floor-scale.ts          ①                    60  −0.05~+0.30%p 눈금·범위 밖 가르기
entities/party-name/components/{school-name,firm-name}.tsx ③ C 열림 50씩  검정 굵은 이름 링크 + `내 사업장` 표지 + HoverCard · party: PartyNameView
entities/party-name/remotes/party-summary-queries.ts ②                40  HoverCard 열 때만 읽기
entities/open-notice/components/open-notice-item.tsx ③ S —            50  열린 공고 두 줄 Item(심화 분석 내 지역·지역 상세) · notice: OpenNoticeView, school·value(slot)
entities/organization-bidders/components/{winners-list,frequent-bidders-list}.tsx ③ C 펼침 60씩  낙찰 업체·자주 넣는 업체(Item + Collapsible) · rows, renderName(slot)
capabilities/live-intake/components/live-list.tsx ③ C 줄 자리       90  transform 줄 목록·묶음 머리·강조 · groups, renderRow
capabilities/live-intake/components/intake-header.tsx ③ C —          70  status 문장·마지막 수집·`새 N건 · 맨 위로`·멈춤 Toggle · view: IntakeHeaderView
capabilities/live-intake/hooks/{use-intake-status,use-live-rows,use-pause}.ts ② 40씩  폴링 하나·새 줄 받기 하나·멈춤 하나(god hook 아님)
capabilities/live-intake/utils/{present-intake,merge-rows}.ts ①   60·80  상태 문장 고르기 · 줄 끼우기
apps/web/e2e/support/screen-checks.ts                                 60  콘솔 오류·계산된 초록·32 숫자 하나
```

## 9.7 넣을 공고 `/work` (W2 #921)

```text
work/page.tsx · load-work-page.ts                 ④·② S —       20·60  로더 {kind}(ready·no-business·checking·pass-waiting·empty·forbidden), 첫 쪽·facets prefetch
work/_utils/work-search.ts                        ①              40  nuqs parser(business·area·item·q·due)
work/_components/work-screen.tsx                  ④ S —          60  틀 slot에 머리·오늘 마감·목록
work/_components/work-frame.tsx · work-skeleton.tsx ③ S —      40·40  sticky 머리 줄·판 틀 / 같은 높이 뼈대
work/_filters/components/work-conditions.tsx      ③ C 열림       70  condition-panel 네 열(값 받는 곳·안 받는 곳·지역·품목) · facets: WorkFacetsView
work/_filters/components/clear-conditions.tsx     ③ C —          20  `조건 지우기`(새 줄이 조건 밖일 때만)
work/_filters/hooks/use-work-conditions.ts        ②              30  주소 조건 읽기·쓰기 하나
work/_filters/remotes/facets-queries.ts           ②              30  getMyBidBoardFacets
work/_filters/utils/present-facets.ts · present-condition-summary.ts ① 100·50  facets → 네 열 줄(건수=그 칸에 걸리는 공고) · 단추 글
work/_today/components/today-due.tsx              ③ S —          50  answer-number + `오늘 진행` 줄 · TodayDueView
work/_today/components/due-bars.tsx               ③ C 고른 막대  70  마감 시각 막대(링크, 기본 line-2, 고른 것만 brand) · DueBarView[]
work/_today/utils/present-today-due.ts            ①              80
work/_list/components/work-list.tsx               ③ C —          60  live-list에 열 머리·마감 묶음 머리·줄 꽂기 · WorkGroupView[]
work/_list/components/work-row.tsx                ③ C —          90  학교(row-mark·school-name·`└`)·품목·하한율·기초금액·값·열기
work/_list/components/business-values.tsx         ③ C —          70  bid-value-cell 여럿 + `값 안 받는 곳 N곳`(까닭 hover·숨은 글) · BusinessValuesView
work/_list/components/open-in-eat.tsx             ③ S —          30  `eaT에서 열기`(X1 전엔 새 창 링크)
work/_list/hooks/use-work-rows.ts                 ②              40  use-live-rows에 board queryOptions 꽂기
work/_list/remotes/board-queries.ts               ②              50  board·arrivals(ids=) queryOptions
work/_list/utils/present-work-groups.ts           ①             120  줄 → 마감 묶음·같은 학교 이어짐·row-mark
work/_list/utils/present-business-values.ts       ①             100  셀 → 보일 칸·접을 수·까닭(긴 실명 fixture로 시험)
```
옛 `_bid-values/`는 이 트리로 바꾸며 지운다.

## 9.8 결과 `/results` (R2 #925)

```text
results/layout.tsx                                ④ S —          40  제목·link-tabs·intake-header slot
results/_components/results-tabs.tsx · results-intake.tsx ③ S·C — 20·20  주소 탭 둘 / 수집 머리 꽂기(내 공고만)
results/_utils/results-search.ts                  ①              40  month·business·result·q·rows
results/page.tsx · load-my-results.ts             ④·② S —      20·60  내 공고 {kind}(ready·empty-month·quiet·pass-waiting·no-business)
results/_mine/components/mine-screen.tsx          ④ S —          50  답 상자·도구 줄·목록 slot
results/_mine/components/mine-hero.tsx            ③ S —          40  `N월 낙찰` 숫자 + 요약 줄 · MineHeroView
results/_mine/components/month-tabs.tsx           ③ S —          30  link-tabs(?m=)
results/_mine/components/business-filter.tsx      ③ C 열림       50  condition-panel 두 열(라디오, 건수=넣은 공고)
results/_mine/components/result-chips.tsx         ③ C —          40  ChoiceChips(0건 막음)
results/_mine/components/ledger-list.tsx          ③ C —          60  live-list + 날 묶음 머리 + `개찰 전 N건` 접힘 줄
results/_mine/components/ledger-row.tsx           ③ C —         100  개찰·학교·사업장(row-mark)·내 값·결과·낙찰 값·낙찰 업체·그때 값
results/_mine/components/then-value.tsx           ③ S —          40  그때 보인 eatbid 값(bid-value-cell inline + 같게/다르게)
results/_mine/hooks/use-ledger-rows.ts            ②              40
results/_mine/remotes/ledger-queries.ts           ②              50
results/_mine/utils/present-ledger-groups.ts · present-ledger-row.ts ① 110·90  날 묶음·요약 / 줄 글·row-mark·둘째 사업장 줄 꼴(400에서 `└ 사업장 N · 결과`)
results/others/page.tsx · load-area-awards.ts     ④·② S —      20·50  {kind}(ready·empty·legacy-area·area-unset)
results/_others/components/others-screen.tsx      ④ S —          40
results/_others/components/awards-hero.tsx        ③ S —          40  `지난 30일 낙찰` + 참가제한지역 링크
results/_others/components/awards-table.tsx       ③ C —          80  Table + 날 묶음 + `30줄 더 보기`
results/_others/components/legacy-area-empty.tsx  ③ S —          30  Empty
results/_others/remotes/awards-queries.ts · utils/present-awards.ts ②·① 40·90
```

## 9.9 심화 분석 `/analysis` 세 탭 (A3 #928 · A4 #929)

```text
shared/lib/analysis-search.ts                     ①              40  period·biz·r·sido parser(세 탭·지역 상세가 함께 씀 — 9.4)
analysis/layout.tsx                               ④ S —          40  제목·link-tabs·도구 줄 slot
analysis/_components/analysis-tabs.tsx · period-filter.tsx · tools-business.tsx ③ S·C·C 열림 25·50·30  layout 전용
(tabs)/page.tsx · load-my-areas.ts                ④·② S —      20·60
(tabs)/_mine/components/mine-screen.tsx           ④ S —          40  목록 | 펼침 판
(tabs)/_mine/components/area-list.tsx             ③ S —          70  묶음 머리 + 줄 Item 링크(?r=, aria-current) — 주소가 읽기를 바꾸므로 server 왕복 · AreaGroupView[]
(tabs)/_mine/components/area-pane.tsx             ④ S —          50  고른 지역 판 조립(로더가 ?r=로 읽은 것)
(tabs)/_mine/components/area-answer.tsx · my-area-record.tsx · area-open-notices.tsx ③ S — 40·60·40  답 / 내 성적 Table / open-notice-item 목록
(tabs)/_mine/components/area-distribution-slot.tsx ③ C 점 토글  40  area-distribution + `우리 사업장이 넣은 값` Toggle
(tabs)/_mine/utils/present-area-list.ts · present-area-pane.ts ①     100·90  정렬·묶음·50건 `–` / 판 표시 모델
(tabs)/national/page.tsx · load-national.ts       ④·② S —      20·50
(tabs)/_national/components/national-screen.tsx   ④ S —          40  grid(지도 판이 표 높이까지 늘어남 — 리뷰 다듬기)
(tabs)/_national/components/national-head.tsx · national-map-panel.tsx ③ S·C — 30·50  숫자 머리 / sido-map + 범례
(tabs)/_national/components/sido-table.tsx · sigungu-table.tsx ③ C·S — 80·70  시도 Table(고름) / 시군구 Table + `시도 전체` rowgroup
(tabs)/_national/hooks/use-selected-sido.ts       ②              20  ?sido=(시도 전체 제한 링크가 펼친 채로 엶)
(tabs)/_national/utils/present-national.ts        ①             120  다섯 단계·50건 `–`·정렬
(tabs)/_components/sido-map.tsx · sido-legend.tsx  ③ C 초점 90·30  17칸·칠 단계·고른 윤곽·roving / 범례(전국·오늘 수집이 씀, 9.4)
(tabs)/_utils/map-steps.ts · sido-paths.ts        ①         50·생성  5분위 / 도형 자산
(tabs)/today/page.tsx · load-today.ts             ④·② S —      20·50
(tabs)/_today/components/today-screen.tsx         ④ S —          60  stage grid
(tabs)/_today/components/today-summary.tsx        ③ C —          50  두 숫자 + 상태 + 멈춤(intake-header 갈래)
(tabs)/_today/components/new-notices-list.tsx · results-list.tsx ③ C — 60·60  live-list + 회차 구분 줄
(tabs)/_today/components/new-notice-row.tsx · result-row.tsx ③ C — 40·40
(tabs)/_today/components/sido-filter-panel.tsx    ③ C 고른 시도  60  sido-map + 시도 Toggle 목록 — 판 폭은 내용만(리뷰 다듬기: 1366 가운데 빈 곳 없앰)
(tabs)/_today/components/round-band-plot.tsx · round-band-bars.tsx · now-line.tsx ④·③·③ C hover·—·— 60·60·30  회차 띠(9.1 규칙 8)
(tabs)/_today/hooks/{use-sido-filter,use-new-notices,use-today-results}.ts ② 20·40·40
(tabs)/_today/remotes/today-queries.ts            ②              50
(tabs)/_today/utils/present-today-lists.ts · present-band.ts · present-today-summary.ts ① 110·100·40
```

## 9.10 지역 상세 `/analysis/areas/[id]` (A5 #930)

```text
page.tsx · load-area.ts                           ④·② S —      20·60  {kind}(ready·too-few·no-data)
_components/area-screen.tsx · area-heading.tsx · area-basis.tsx ④·③·③ S — 70·40·20  grid / Breadcrumb·제목·기간 / 기준·출처
_summary/components/area-summary.tsx              ③ S —          40  stat-strip 여섯
_distribution/components/distribution-panel.tsx   ④ C —          50  답·조건·범례 토글·area-distribution
_distribution/components/area-conditions.tsx · dots-toggle.tsx ③ C 열림·— 50·20
_distribution/hooks/use-area-conditions.ts · utils/present-distribution.ts ②·① 20·80
_months/components/month-chart.tsx · utils/present-months.ts ③ C·① 80·60  ECharts 막대+선
_schools/components/area-schools-table.tsx · _winners/components/area-winners-table.tsx ③ C·S 70·60  Table + `모두 보기`(slice, 9.1 규칙 9)
_record/components/area-record-panel.tsx · remotes/area-record-queries.ts ③ C·② 70·30  business-picker + Table
_open/components/area-open-notices.tsx · _siblings/components/sibling-areas.tsx ③ S — 40·40
```

## 9.11 공고 상세 `/auctions/[auctionId]` (D2 #932)

```text
page.tsx · load-auction.ts                        ④·② S —      20·70  {kind}(before-open·roster-waiting·roster·failed)
_components/auction-screen.tsx                    ④ S —          30  kind → pre / post 화면
_components/auction-heading.tsx · _utils/present-heading.ts ③·① S — 60·80  머리 띠(대기면 Skeleton 자리)
_components/same-day-notices.tsx                  ③ S —          40  같은 날 공고 Item
_pre/components/pre-screen.tsx                    ④ S —          40  읽기 결과를 칸 slot으로(server 칸을 children으로 client 틀에 넘김)
_pre/components/pre-grid.tsx                      ④ C 보기      60  grid 틀 + `data-view` + 탭 줄(Tabs List만). 칸 넷(그림 판·표·낙찰 업체 칸·값 칸)을 slot으로 놓음 — 낙찰 업체 칸은 한 번만, 좁으면 탭 자리·넓으면 셋째 칸(9.1 규칙 7)
_pre/components/bidders-section.tsx               ③ S —          40  `section`(제목·`aria-labelledby`) 안에 organization-bidders 둘
_pre/hooks/use-past-view.ts                       ②              40  ?view 읽기·쓰기 + 틀 폭 2400 넘으면 `past`로 돌림
_pre/components/past-awards-panel.tsx             ④ C —          60  답 + 조건 + 범례 + 그림 slot(탭 줄은 pre-grid가 쥠)
_pre/components/past-awards-plot.tsx · past-awards-dots.tsx · past-awards-legend.tsx · past-awards-conditions.tsx ④·③·③·③ C hover·—·—·열림 60·60·40·50  floor-plot 층 위 점(9.1 규칙 8)
_pre/components/past-awards-table.tsx             ③ C 펼침       80  Table + 처음 6줄(slice)
_pre/components/value-rail.tsx                    ④ C —          50  use-picked-business·bid-values 읽기를 칸에 잇기
_pre/components/picked-value.tsx · other-businesses.tsx ③ C·C —·펼침 60·50  business-picker + bid-value-cell hero + 계산 시각 + `eaT에서 열기` / 다른 사업장 Collapsible
_pre/hooks/{use-past-conditions,use-plot-layers,use-picked-business}.ts ② 30·20·20
_pre/remotes/past-awards-queries.ts · bid-values-queries.ts ②     40·30
_pre/utils/present-past-awards.ts · present-value-rail.ts ①       140·80
_post/components/post-screen.tsx                  ④ S —          60  grid, waiting은 같은 판을 Skeleton으로
_post/components/value-place-panel.tsx · value-place-plot.tsx · value-place-dots.tsx · value-place-labels.tsx ③·④·③·③ C —·hover·—·— 60·60·60·60  답 + 범례 / 한 줄 점 그림(9.1 규칙 8) / 점 / 이름표(§6.6)
_post/components/floor-spread-panel.tsx           ③ C —          60  area-distribution + stat-strip
_post/components/roster-table.tsx                 ③ C 펼침      100  Table + 하한선 나눔 rowgroup + 하한미달 펼침(useState·slice, 규칙 9)
_post/components/roster-waiting.tsx · failed-state.tsx ③ S —     60·30  판 셋 같은 높이 Skeleton / Empty
_post/components/past-awards-mini.tsx · my-results-rail.tsx ③ S·C — 60·80  줄임 그림 + 표 6줄 / 사업장 줄·안 넣음 Collapsible
_post/hooks/use-outcome.ts · remotes/outcome-queries.ts ②         30·40  명단 대기 → 명단 바뀜을 읽는 hook 하나(post-screen의 client 잎이 부름)
_post/utils/present-roster.ts · present-my-results.ts · present-value-place.ts · layout-dot-labels.ts ① 120·90·80·120
```
낙찰 업체·자주 넣는 업체는 `entities/organization-bidders`(학교 상세도 씀).

## 9.12 학교 상세 `/organizations/[id]` (D4 #934)

```text
page.tsx · load-organization.ts                   ④·② S —      20·70  {kind}(open·none·few)
_utils/organization-search.ts                     ①              40  조건·사업장을 주소에(뒤로 와도 같은 화면)
_components/organization-screen.tsx · organization-heading.tsx ④·③ S — 60·40  grid / 주소 한 줄·`지도에서 보기`·fact-list
_open/components/open-notices.tsx                 ③ S —          60  3열 Item + bid-value-cell + Empty
_past/components/past-panel.tsx                   ④ C —          60  답·조건·범례·그림·0건 slot
_past/components/past-conditions.tsx · past-plot.tsx · past-dots.tsx · zero-conditions.tsx ③·④·③·③ C 열림·hover·—·— 70·60·60·20  0건 Empty는 하나를 세 판이 씀
_past/hooks/use-past-conditions.ts · utils/present-past.ts ②·①   30·130
_scatter/components/scatter-plot.tsx · scatter-dots.tsx · log-axis.tsx · utils/present-scatter.ts ④·③·③·① C hover·—·— 60·50·40·80  로그 축 산점도(9.1 규칙 8)
_table/components/past-table.tsx · utils/present-past-rows.ts ③ C·① 90·80  Table + 처음 10줄(slice)
_record/components/my-record-panel.tsx            ③ C —          70  business-picker + 두 행
_areas/components/eligibility-areas.tsx           ③ S —          30  참가제한지역 Item(코드로 링크)
```

## 9.13 업체 찾기 `/firms` · 업체 상세 `/firms/[id]` · 머리 검색 (F2 #938)

```text
firms/page.tsx · load-firm-search.ts              ④·② S —      20·50  {kind}(ready·none·limit), 찾는 중은 loading.tsx Skeleton
firms/_search/components/search-screen.tsx        ④ S —          50
firms/_search/components/search-form.tsx · search-answer.tsx · search-conditions.tsx ③ C·S·C — · — · 열림 40·30·60
firms/_search/components/firm-results-table.tsx · search-states.tsx ③ S — 90·40  Table + rowgroup + 줄 전체 링크 / Empty·한도
firms/_search/hooks/use-search-conditions.ts · utils/present-firm-results.ts ②·① 20·100
firms/[supplierPartyId]/page.tsx · load-firm.ts   ④·② S —      20·60
_components/firm-screen.tsx · firm-heading.tsx · firm-source-note.tsx ④·③·③ S — 60·30·20
_summary/components/firm-summary-panel.tsx        ④ C —          50  use-firm-group 쥐고 칸에 잇기
_summary/components/{firm-period-tabs,firm-group-chips,firm-summary-numbers}.tsx ③ C·C·S — 30·40·60  Tabs(기간) / ChoiceChips(묶음) / answer-number + stat-strip + fact-list
_summary/hooks/use-firm-group.ts                  ②              20
_months/components/firm-month-bars.tsx           ③ C —          70  ECharts 막대 + 낙찰 숫자 줄
_values/components/firm-value-plot.tsx · firm-value-dots.tsx · side-bars.tsx · utils/present-firm-values.ts ④·③·③·① C hover·핀 60·60·40·120  점 + 옆 분포(9.1 규칙 8)
_bids/components/firm-bids-table.tsx              ③ C 펼침       90  Tabs(전체|낙찰만) + 학교 필터 칩 + Table + 처음 20줄(slice, `접기` 글 있음)
_items/components/firm-items.tsx                  ③ S —          50  품목 비율 막대 = shadcn `Progress`
_rail/components/frequent-schools.tsx · taken-by-firms.tsx ③ C·S — 50·40
shell/layout/top-bar-search.tsx                   ③ C 열림       60  Popover + Command — 업체 찾기로 가는 길은 이 칸 하나
```

N1(#937)은 `nav-config`와 `ROUTES`만 바꿔 새 컴포넌트가 없다.
