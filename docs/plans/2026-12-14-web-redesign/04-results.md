# 4. 결과 (R3) — `내 공고 | 내 지역 다른 공고`

[목차로](README.md) · 시안 `result-hd/r3`(구조·즉시 반영, 고침 회차 1), 와이어 `Result`(12-14 탭·마지막 수집·멈춤 반영). 폭 wide 1760.
로그인 첫 화면이다. 지도 화면의 `넣은 공고` 구역은 `내 공고`가, `안 넣은 공고` 구역은 `내 지역 다른 공고`가 맡는다(지도 합침 결정 1).

## 4.1 주소와 탭

- 새 주소 `/results`(내 공고) · `/results/others`(내 지역 다른 공고). `/today`는 걷는다(apps/web AGENTS "걷을 화면") — `next.config`의 영구
  redirect `/today → /results`로 옛 즐겨찾기를 살린다. 메뉴 주소는 조각 N1이 바꾼다(그 사이 메뉴는 redirect로 간다).
- 탭이 다른 자료를 읽으므로 탭은 **주소 조각**이다(component-design 5절: 질의를 바꾸면 서버 왕복). 두 탭이 같은 머리(제목 `결과`·수집 머리·탭 줄)를
  쓰므로 `app/(workspace)/results/layout.tsx`가 머리와 탭 줄을 소유하고 탭을 바꿔도 머리는 다시 그리지 않는다. 탭 줄은 `<nav>` + 링크 +
  `aria-current="page"`(shadcn `Tabs`는 tabpanel 의미라 주소 이동에 맞지 않는다).
- parallel route(`@slot`)는 쓰지 않는다. 칸들이 따로 주소를 갖지 않고 Suspense 경계로 충분하다.

## 4.2 내 공고

| 칸 | 보이는 것 | 자료 | 출처 | API |
|---|---|---|---|---|
| 달 칩(판 안 맨 위) | 개찰 달 칩, 고른 달 `aria-current` | 달별 건수 | `core` 투찰·개찰 | 새 operation ① 의 `months` |
| 주인공 | `11월 낙찰` 32 · 결과 칩 건수(전체·낙찰·하한 위·하한미달·유찰·결과 모름) · 명단 대기 칩 | 집계 | `core` | ① |
| 사업장 고르기 | 전체 · 목록 · 찾기(10곳+) | 사업장 | `app` | `listMyBusinesses` |
| 넣은 공고 표 | 개찰 · 학교 · 사업장 · 내 값 · 결과 · 낙찰 값 · 낙찰과 차이 · 하한선 · 그때 보인 eatbid 값(같게/다르게) · 낙찰 업체, 100줄씩 | 계정의 모든 사업장 장부 | `core` 투찰·명단 + `app` 장부(보인 값) | ① |
| 줄 표지 | 결과가 들어온 줄 `방금 들어옴` | 결과가 화면에 처음 보인 시각 | mart `result_visible_at`(§2.3) | ② |

**① 새 operation `getMyAuctionLedger`** · `GET /v1/me/auction-ledger?month=YYYY-MM&businessId[]=&result=&q=&cursor=`
- 지금 `getBusinessAuctionLedger`는 사업장 하나씩이다. 업체 10곳+ 계정에서 사업장마다 부르면 요청이 10배가 되고 한 표로 합치는 정렬·쪽 나눔을
  web이 하게 된다. 그래서 계정 단위 읽기를 새로 둔다. 줄 schema는 같은 `auction-ledger` family의 줄을 그대로 쓴다.
- 200 `MyAuctionLedgerV1Response`: `{ month, months: [{ month, count }], summary: { total, won, aboveFloor, belowFloor, failed, unknown, rosterPending }, rows, nextCursor, meta }`.
  401·403 Problem. 이용권 없음은 200 + `pass` 갈래(R3에서는 표를 흐리게 했으나, 12-14 사장님 결정으로 표와 지난 eatbid 값을 그대로 보인다 — 이용권 밖 달 값은 `include=before-pass`, #1150).
- 결과 다섯 말과 `결과 모름`·`명단 대기`는 서버 union 값이다(`unknown`은 유효 상태, AGENTS 3). 화면이 문자열로 다시 판정하지 않는다.

**② 바뀐 줄 `listMyAuctionLedgerArrivals`(부르는 화면이 없어 #1360에서 ①의 `ids=`와 함께 지움)** — §2.3 꼴(id만). 결과 탭에서는 "새 줄"보다 **명단 대기 → 결과로 바뀐 줄**이 대부분이라 줄 존재가 아니라
줄 상태(결과 union·명단 발행 여부)를 `sinceBuildId`의 build와 비교해 바뀐 `{ auctionAttemptId, businessId }`를 돌려준다. 화면은 그 키로 ①을 `ids=`
조건으로 다시 읽어 같은 키의 줄을 바꿔 끼운다(없으면 더함). 장부 원천이 `core`라 build가 없는 줄은 `result_visible_at`이 그 build 뒤인 것으로 가른다 — R1에서 확인.

**서버.** 모듈 `procurement`, use case `GetMyAuctionLedger`(port `MyAuctionLedgerReader`). 계정의 사업장 집합(`app`) → 그 업체들의
`core.bid_submission`을 개찰 달로. 인덱스 `bid_submission_supplier_party_opened_idx (supplier_party_id, opened_at)`가 맞는다. 성수기 한 달 계정 10곳은
수백 줄이라 쪽 100줄·keyset cursor `(opened_at desc, auction_attempt_id desc)`. 요약은 같은 거래의 집계 한 번.

## 4.3 내 지역 다른 공고

| 칸 | 보이는 것 | 자료 | 출처 |
|---|---|---|---|
| 주인공 | `지난 30일 낙찰` 32 + 한 줄(참가제한지역 목록 · 내가 안 넣은 공고) | 건수(아래 표와 같은 질의의 총수) | `core` 회차 사실 |
| 기준 줄 | `개찰 기준 지난 30일 · 10-25 ~ 11-24` | 기간 | 서버 |
| 표 | 개찰일 묶음 머리 · 개찰 · 학교(둘째 줄 공고번호) · 참가제한지역 · 낙찰 업체 · 참여 · 낙찰 값, 30줄씩 | 낙찰된 공고 | `core` 회차 사실 |
| 옛 코드 사업장 | `광주 전체 · 전남 전체는 지금 eaT 공고에 쓰이지 않아요`, 그 사업장만이면 32 자리 `–` | 사업장 지역 코드의 사용 여부 | `core` code scheme 유효기간 |

**③ 새 operation `listMyAreaAwards`** · `GET /v1/me/area-awards?businessId[]=&q=&cursor=` (resource `me`, family `area-awards`)
- 200 `{ period: { from, through }, areas: [{ eligibilityAreaId, label, inUse }], total, rows, nextCursor, meta }`. 줄: `auctionAttemptId`, `openedAt`,
  `organization{id,name}`, `eligibilityArea{id,label}`, `winner{supplierPartyId,name}|null`, `participantCount`, `awardedRate`(기초금액 대비 %, exact decimal).
- **내 지역 = 고른 사업장들의 참가제한지역**(지난 12달 투찰 지역, 없으면 운영자가 정한 지역 — state-words §3.2 `area.unset` 규칙). 사업장 축 없이 센다.
- **내가 넣은 공고는 뺀다**(계정 사업장 투찰이 있는 회차 anti-join). 실제 고객 업체가 낙찰한 공고도 **낙찰 업체 실명으로 포함**한다(R3 개발로 넘길 것 —
  배정만 숨기고 실명은 보임, 메모 "낙찰 업체 실명").
- 두 탭의 공개 규칙은 같다: 명단을 수집해 발행한 때 들어온다(시안의 `개찰 뒤 30분` 규칙은 쓰지 않는다).

**서버 — ADR 0106 결정 5 그대로: 줄은 mart가 아니라 장부가 쓰는 회차 사실 SQL로 읽는다.** 이 operation은 지도 `낙찰 소식`의 `안 넣은 공고` 구역이
옮겨 온 것이다(issue #809를 이 자리로 옮김). 업체 축 없는 회차 사실(`ledgerRoundsCte` + `roundFactOf`, #445) 중 낙찰 회차, 지역은 사업장 지역 집합의 코드를
하나라도 포함한 회차(ADR 0089 넣을 공고 목록 규칙, #419), 개찰 기준 지난 30일, 격리 회차·명단 미관측 제외, 단독입찰은 묶음 경로(`latestSoloBidCte`).
낙찰 업체 이름은 최근 명단 라벨, 링크는 `supplier_party_id`, `참여 N곳`은 명단의 업체 수. eatbid 값·품목 거름 없음.

- **주인공 32는 이 목록 질의의 총수다.** mart(`eligibility_round`)의 30일 숫자와 섞지 않는다 — 0106이 적었듯 mart 칸 숫자(관측된 낙찰 결정·산출 시각 기준)와
  장부 목록(계산상 낙찰 포함·수집 반영 시각 기준)은 같지 않다. 그래서 이 탭은 장부 쪽 하나로 센다. 심화 분석의 지역 숫자는 mart(§5.2)다.
- 성수기 30일 경남 한 시도 제한 묶음은 1천 건 안팎 — 30줄 keyset `(opened_at desc, auction_attempt_id desc)`. R1에서 11월 성수기로 EXPLAIN을 재 적는다.
- 내가 넣은 공고 anti-join은 `core.bid_submission`(계정 사업장, 어느 revision에든 있으면 제외).
- 바뀐 줄 표지는 mart build가 아니라 회차 요약의 `result_visible_at`(§2.3)으로 가른다.

## 4.4 웹

```text
app/(workspace)/results/
  layout.tsx                 머리(제목·수집 머리)·탭 줄 — server, 수집 머리만 client 잎
  page.tsx · loading.tsx · error.tsx · load-my-results.ts          (내 공고)
  others/page.tsx · loading.tsx · error.tsx · load-area-awards.ts  (내 지역 다른 공고)
  _components/results-header.tsx, results-tabs.tsx, *-skeleton.tsx
  _mine/   components/month-chips.tsx, result-summary.tsx, ledger-table.tsx   remotes/ledger-queries.ts   utils/present-ledger-row.ts
  _others/ components/awards-hero.tsx, awards-table.tsx, legacy-area-note.tsx  remotes/awards-queries.ts   utils/present-awards.ts
  _utils/results-search.ts   (month · business · result · q · rows)
```

- 사업장 고르기는 지금 `review/_business`와 `organizations/.../_summary`에 둘 따로 있다 → **entity `business-picker`로 올린다**(결과·넣을 공고·학교·지역 상세가 씀).
  조각 K0에서 올리고 두 옛 사본은 그 화면을 다시 지을 때 지운다.
- 이름 hover 요약 카드(학교·업체): shadcn `HoverCard` + 마우스를 올릴 때만 부르는 query. 키보드 초점에서도 열린다.
- 상태 갈래: 내 공고 `ready`·`empty-month`(`이번 달 넣은 공고가 없어요` + `지난달로`)·`quiet`(오늘 개찰 없음 — 수집 머리만)·`pass-waiting`·`no-business`;
  다른 공고 `ready`·`empty`·`legacy-area`(옛 코드 사업장)·`area-unset`(`business.checking`)·`read-failed`(그 판만).
- 유찰 줄의 `다시 연 공고` 링크는 원본 관계(`supersedesAttemptId`, AGENTS 4)를 응답이 실을 때만 — 문자열 접미사로 잇지 않는다.
- 라이브러리: `DataTable`, `HoverCard`, `Combobox`, `Skeleton`, nuqs. 새 의존성 없음.

## 4.5 조각

| 조각 | 내용 | owned path | 앞 | 병렬 | 시험 |
|---|---|---|---|---|---|
| M1 참가제한지역 mart | `eligibility_round`·`eligibility_area_period_summary` 채움(dataplane), mart 등록 이름의 build 단계, replay 확인 | `apps/dataplane/src/eatbid/mart/eligibility_round*.py`, WorkflowTemplate 단계 | M0(표·등록) | L1·W1과 병렬 | pytest(함께 연 공고 둘, 시도 전체, 정확한 가운데값, 고정 기간 요약 = 줄 질의), build 원자성, replay 한 번(사장님 확인) |
| R1 계약·서버 | `getMyAuctionLedger`·arrivals(줄 상태 비교)·`listMyAreaAwards` | `packages/contracts/src/api/v1/me/{auction-ledger,area-awards}*`, `apps/server/src/modules/procurement/**/{my-auction-ledger,area-awards}*` | L1, M0(`result_visible_at`) | 계약 lane(W1 뒤) | 계약 check, 통합(anti-join 내 투찰, 옛 코드 지역, keyset, 명단 대기 → 결과 바뀜) |
| R2 화면 | 새 `/results` 두 탭, `/today` 지움 + redirect | `apps/web/src/app/(workspace)/results/**`, `app/(workspace)/today/**`(지움), `next.config.ts`(redirect 한 줄) | R1, L2, S1~S3, K0 | W2와 병렬 | e2e result-screen(두 탭·들어옴·멈춤·늦음·400), 디자인 리뷰 |
