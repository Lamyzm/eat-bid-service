# 3. 넣을 공고 (W3)

[목차로](README.md) · 시안: `work-hd/w3`(구조·즉시 반영), 겉모양 `kit/final/w2.html`(K1). 와이어 `Work`(12-12 확인, 12-13 W2 배치).
폭 wide 1760. 주소 `/work` 유지(본보기 화면이라 폴더 꼴은 이미 ADR 0075 꼴).

화면이 푸는 질문: **오늘·곧 마감인 공고에 사업장마다 얼마를 넣나.** 주 행동은 줄 → 공고 상세, 줄 끝 `eaT에서 열기`(확장).

## 3.1 칸과 자료

| 칸(점선 = 경계) | 보이는 것 | 자료 | 출처 | 지금 API |
|---|---|---|---|---|
| 머리 | `넣을 공고` · 기준 시각 · 수집 머리(§2) · `오늘 진행` 링크 | 수집 표지 | `ingest.run`, `mart.build` | 새 `intake.status`(§2) |
| 오늘 진행 한 줄 | `값 채움 15 · eaT에 들어감 11` | 확장 관측 장부 | `app` | #904가 만드는 operation(이 계획 밖, 그 issue가 소유) |
| 조건 단추 하나 | 사업장(10곳+ 고르기·찾기) · 참가제한지역 · 품목, 고를 때마다 `바꾸면 N건`, 0건 막음 | 조건별 건수 | `mart.open_auction_snapshot` | **넓힘** — 아래 ② |
| 오늘 마감(주인공 32) | 마감 시각 묶음 막대, 줄마다 학교·기초금액·하한율·지역·품목, 사업장별 값 칸(넣을 수 있는 곳만, 넘치면 `+N곳 더`) | 열린 공고 + 사업장별 값 | `mart.open_auction_snapshot`, 값 원장(ADR 0115·0118) | `getMyBidBoard` |
| 내일부터 | 마감일 묶음 머리 + 줄, 30일 안, 100줄씩 더 보기, 줄 펼치면 사업장마다 | 같음 | 같음 | `getMyBidBoard` + 쪽 나눔 **넓힘** |
| 줄 표지 | `방금 들어옴`/`N분 전 들어옴` | 화면에 처음 보인 시각 | mart `first_visible_at`(§2.3) | 새 바뀐 줄 읽기 ③ |

- 값 칸 갈래(union, ①층 `present-value-cell.ts`): `value`(범위 % + `계산 전 N곳`) · `floor-88`(`–`, 글 없음 — PDR-0031 결정 10) ·
  `pass-waiting`/`pass-ended`(칸 모양 두고 흐림) · `not-yet` · `out-of-area`(접음) · `unknown`(`–`). 같은 판정을 공고 상세·학교 상세·지역 상세의
  `열린 공고` 줄도 쓰므로 **entity `bid-value-cell`로 올린다**(두 화면 이상, apps/web AGENTS entities 조건).
- 마감이 지나면 줄이 빠지고 32가 줄어야 한다(W3 "개발로 넘길 것"). 서버가 아니라 화면 시계로 판정한다: ①층 `present-deadline.ts`가 주입된
  Clock으로 지난 줄을 걸러 낸다. 1분 시계 하나(`useMinuteClock`)를 머리와 같이 쓴다.

## 3.2 계약

**① `getMyBidBoard`에 조건과 쪽 나눔을 opt-in으로 더한다.** 응답 key를 더하면 옛 web이 깨지므로(메모 "응답 key 추가") 새 query를 보낸 요청에만
새 key를 싣는다.
- 새 입력: `businessId[]`(사업장), `eligibilityAreaId[]`, `item[]`, `q`(학교·공고번호 찾기), `due`(`today|3d|7d|30d` 마감 칩), `ids[]`(바뀐 줄 다시 읽기),
  `page=deadline-groups&cursor=`. 이름에 `firm`을 쓰지 않는다 — 고객 화면에서 업체(`SupplierParty`)와 내 사업장(`registered_business`)은 다른 것이다.
- **사업장 소유는 서버가 확인한다.** `businessId[]`의 모든 값이 이 계정 workspace의 등록 사업장이 아니면 403 Problem. 화면이 가린 값을 믿지 않는다.
- 값 칸은 지금처럼 이 읽기가 값 장부(사용자가 본 값, ADR 0062)를 함께 남긴다. 바뀐 줄의 값도 이 길(`ids[]`)로만 받는다 — 값이 장부 밖으로 새지 않게.
- 지금 이 operation이 30일·마감일 묶음을 주는지는 W1의 첫 일로 확인한다(PDR-0031 결정 5가 아직 Proposed라 30일 범위가 구현돼 있지 않을 수 있다).

**② 조건 건수 — 새 operation `getMyBidBoardFacets`** · `GET /v1/me/bid-board/facets`
- 입력: ①과 같은 조건(`businessId[]`, `eligibilityAreaId[]`, `item[]`, `q`, `due`)과 `asOfBuildId`. 소유 확인도 같다.
- 200 `MyBidBoardFacetsV1Response`: `{ buildId, total, byBusiness: [{ businessId, count }], byArea: [{ eligibilityAreaId, count }], byItem: [{ item, count }], byDue: [{ due, count }] }` —
  각 축은 **그 축만 뺀 나머지 조건**으로 센 수(고르면 남는 건수, K2 결정). 401·403(이용권 없음은 200 + `pass`) Problem.
- **숫자 뜻:** 넣을 공고 조건 판은 세 칸 묶음 꼴이라 칸 옆 숫자는 **다른 묶음 조건 아래 그 칸에 걸리는 공고 수**다 — 공고 상세의 "바꾸면 남는 건수"와
  다르다(§8.6). 판 아래 `숫자는 그 칸에 걸리는 공고` 한 줄. 막는 칸은 누르면 0건이 되는 칸 하나뿐.
- 왜 따로: 목록 응답에 넣으면 쪽마다 같은 집계를 다시 하고, 조건 판을 열 때만 필요하다(판을 열 때 부름).

**③ 바뀐 줄 — 새 operation `listMyBidBoardArrivals`** · `GET /v1/me/bid-board/arrivals?sinceBuildId=&…조건`
- 200 `{ kind: 'rows', ids: [{ auctionAttemptId, arrivedAt: Instant | null }], throughBuildId, asOf }` | `{ kind: 'reload', asOf }`.
  **id만 준다**(§2.3). 화면은 끼우는 순간 ①을 `ids[]`로 불러 값 칸까지 받는다.

## 3.3 서버

- 모듈 `procurement`(지금 `/me/bid-board`가 있는 곳). use case 둘을 더한다: `GetMyBidBoardFacets`, `ListMyBidBoardArrivals`.
  port는 지금 bid-board reader를 넓히지 않고 `BidBoardFacetReader`·`BidBoardArrivalReader`로 따로 둔다(바뀌는 까닭이 다르다).
- arrivals 쿼리: 두 build의 `open_auction_snapshot`을 `auction_attempt_id`로 anti-join(`build_id = 새`에 있고 `= 옛`에 없음). 인덱스
  `open_auction_snapshot_build_closes_idx (build_id, closes_at, auction_attempt_id)`가 이미 있다. `sinceBuildId`가 활성 build 둘 이상 앞이어도 `mart.build`에 남아 있으면(보존 7일) 그대로 비교하고, 지워졌거나 줄이 너무 많으면 `reload`(화면은 `새 공고 불러오기` 칩, §2.3).
- facets 쿼리: 한 번의 `GROUP BY GROUPING SETS`로 세 축. 성수기 열린 공고 약 1.5만 줄 × 지역 필터라 build 하나 안에서 수 ms~수십 ms 예상 —
  W1에서 운영 읽기 `EXPLAIN (ANALYZE, BUFFERS)`로 재서 PR에 적는다(성수기 기준은 11-18 같은 build를 고른다).
- 재현 정보: 응답 `meta`에 `openAuctionBuildId`와 값 원장 기준 시각을 싣는다(지금 응답이 이미 build를 실으면 그대로).

## 3.4 웹

```text
app/(workspace)/work/
  page.tsx · loading.tsx · error.tsx · load-work-page.ts   ← 지금 그대로, 로더가 {kind} union
  _components/work-screen.tsx        ④ 조립: 머리 · 조건 · 오늘 마감 · 내일부터
  _components/work-screen-skeleton.tsx
  _filters/  components/condition-button.tsx, condition-panel.tsx(Popover), search-box.tsx(q), due-chips.tsx(due)  hooks/use-board-facets.ts  utils/present-facets.ts
  _today/    components/today-due.tsx, due-bar.tsx                        utils/present-today-due.ts
  _later/    components/later-table.tsx(DataTable, 묶음 머리)  remotes/later-queries.ts(100줄씩)
  _utils/work-search.ts              ← nuqs parser(business·area·item·q·due)
```

- server/client 경계: `page`·로더·머리 글은 server. 목록 둘(오늘 마감·내일부터)은 새 줄이 끼어야 하므로 client 잎이며, 첫 자료는 로더가
  TanStack Query에 prefetch하고 `HydrationBoundary`로 넘긴다(데이터 본문을 props로 넘기지 않는다 — component-design 4절).
  즉시 반영은 `capabilities/live-intake`의 `useLiveRows`에 `listMyBidBoardArrivals` queryOptions를 꽂는다.
- 경계: 머리·조건은 route Suspense 하나, `오늘 진행`·오늘 마감·내일부터는 점선마다 Suspense + `SectionBoundary`.
- 상태 갈래(로더 union): `ready` · `no-business`(`block.no-business`) · `checking`(`business.checking`/`-some`) · `pass-waiting`(값 칸만 흐림, 목록은 보임) ·
  `empty`(`마감 전 공고 없음` + `조건 바꾸기`) · `forbidden`.
- 줄 끝 `eaT에서 열기`는 확장에 공고를 여는 신호만 보낸다(ADR 0077, 웹은 칸을 채우지 않음). 확장이 없으면 단추 대신 `크롬에 추가` 링크.
  **웹 → 확장 통로는 지금 없다**(확장은 eaT 화면 옆 패널만). `externally_connectable`로 웹 origin을 열고 확장이 있는지·공고 열기를 받는 조각 X1이
  먼저다(§7.2, Q7 답: #904 다음 차례). X1 전에는 `eaT에서 열기`가 eaT 공고 주소를 새 창으로 연다.

## 3.5 라이브러리

| 쓸 것 | 까닭 |
|---|---|
| shadcn `Popover`(조건 판), `Checkbox`, `Combobox`(사업장 찾기), `Collapsible`(`+N곳 더`·묶음 펼침), `Skeleton`, `Button` | 이미 있음. 조건 판은 Esc → 단추로 초점(K1 고침 9) |
| `shared/ui/data-table`(TanStack Table) | 내일부터 표: 열 고르기·머리 눌러 정렬(서버 정렬, 100줄 쪽) |
| nuqs | 조건·몇 줄까지 봤는지 주소에 남김(뒤로 와도 같은 자리) |
| 새 의존성 | 없음 |

## 3.6 조각

| 조각 | 내용 | owned path | 앞 | 병렬 | 시험 |
|---|---|---|---|---|---|
| W1 계약·서버 | 조건(사업장·지역·품목·q·마감)·소유 확인·`ids[]`, facets·arrivals operation, 쪽 나눔 opt-in, EXPLAIN | `packages/contracts/src/api/v1/me/bid-board*`, `apps/server/src/modules/procurement/**/bid-board-*` | L1, M0 | 계약 lane(L1 뒤) | 계약 check 셋, 서버 통합(두 build anti-join, reload, facets 축 제외 규칙, 남의 사업장 403, 바뀐 줄 값이 장부에 남음) |
| W2 화면 | K1 겉모양, 조건 판·찾기·마감 칩, 오늘 마감·내일부터, 즉시 반영 연결 | `apps/web/src/app/(workspace)/work/**` | W1, L2, S1~S3, K0, E1 | R2와 병렬(파일 안 겹침) | 표시 모델 단위(마감 지남·값 칸 갈래), e2e work-screen(들어옴·멈춤·조건 밖·400), 디자인 리뷰 |
