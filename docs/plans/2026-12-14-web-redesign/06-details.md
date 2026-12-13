# 6. 상세 — 공고 · 학교 · 업체, 그리고 머리 검색 · 업체 찾기

[목차로](README.md) · 시안 T1 모음(https://claude.ai/artifact/3k2rEJoGtXP6Pujf24k1eL), 공고 상세 K1 `kit/final/n2.html`, 와이어 `DetailPre`·`DetailPost`·`School`·`Firm`·`FirmSearch`.
폭: 공고·학교·업체 상세 **fill**(학교·업체는 12-14 결정 12로 wide → fill), 업체 찾기 wide.

공통: 세 상세는 주소를 유지하고 **속을 새 폴더 꼴로 다시 짓는다**(`/auctions/[auctionId]`는 apps/web AGENTS의 걷을 화면이라 옛 사사 폴더는 지우고 같은 주소에
새로 둔다 — 확장·결과·넣을 공고가 이 주소로 링크한다). 공개 사실 칸은 server에서 그리고, 내 사업장 칸(값·내 결과·내 성적·겹쳐 보기)만 client query로
겹친다(component-design 5절 "공유 사실은 서버, 개인 겹침은 브라우저"). 사업장 고르기는 entity `business-picker`(§4.4). 입력 `preferAreaId`를 받아 이 공고·학교의 참가제한지역에 넣을 수 있는 사업장을 위에 둔다(표시 순서만, 거르지 않음).

**업체 이름은 실명이다**(사장님 12-10·12-14). 시안은 고객 흔적을 지우려고 이름을 가렸지만 구현은 eaT가 공개한 낙찰 업체·개찰 명단 업체를
`supplier_label` 그대로 보인다(PDR-0027 결정 6). 누가 우리 고객인지(이용권 계정의 사업장 배정, PDR-0010·ADR 0089)는 어디에도 보이지 않는다 —
응답에 그 표지를 싣지 않는 것을 서버 계약 시험이 지킨다. 내 사업장 표지는 이 계정의 사업장에만 붙는다.

## 6.1 공고 상세 — 개찰 전 · 개찰 뒤 (같은 주소)

| 칸(점선) | 개찰 전 | 개찰 뒤 | 자료 | API |
|---|---|---|---|---|
| 머리 | 학교(→ 학교 상세) · 공고 이름·번호(eaT 원문 링크) · 마감 남은 시간 · 기초금액 · 하한율 · 참가제한지역 · 품목 · `같은 날 이 학교 공고 N건 더` | 개찰 시각 · 낙찰 업체 · 낙찰 값 · 하한선 · 하한미달 N곳·참여 N곳 | `core` 공고 | `findAuction` |
| 값 자리 그림 | — | 가로 한 줄(기초금액 대비 % 축): 하한미달 구역·하한선·낙찰 값·내 값·그때 보인 eatbid 값 | 명단 + 장부 | `getAuctionRoster` + 새 ③ |
| 명단 | — | 찾기·정렬, 내 사업장 줄 모두 파랑, 하한미달은 아래 구역, `명단 대기`(보통 21~24분 뒤)·`유찰`(다시 연 공고 링크 — 원본 관계 `supersedesAttemptId`가 있을 때만, AGENTS 4)·`결과 모름` | `core` | `getAuctionRoster` |
| 지난 공고 판 | 탭 `지난 낙찰 · 낙찰 업체 · 같은 날`, 조건 단추 하나(`1년 · 하한율 90% · 기초금액 비슷한 공고`), 답 32 `+0.025%p 하한선 위`, 점 그림(이 학교 진하게·같은 참가제한지역·같은 하한율 옅게), 표 6줄 + 모두 보기 | 같은 판, 이 공고 점이 함께 | 학교 장부 + 지역 점 | `getOrganizationAuctionLedger`, 새 ① |
| 지역 비교 | 같은 참가제한지역 분포에 이 공고 자리 | 같음 | `eligibility_round` | `getAreaDistribution`(§5.6) |
| 학교 위치 | 주소 한 줄 + `지도에서 보기`(새 창) | 같음 | `core` 기관 주소 | `findAuction`(Q2 답: 작은 지도 없음) |
| 오른쪽 칸(따라옴) | 넣을 수 있는 사업장 N곳, 고른 사업장 크게(% · 금액), 나머지 한 줄씩, 제한지역 밖 접음, `eaT에서 이 공고 열기`, `어제 21:10 계산` | 내 결과: 사업장마다 내 값·결과 칩·N곳 중 M번째·낙찰과 차이·같게/다르게 | 값 원장(ADR 0118)·장부 | 새 ②·③ |

**새 operation.**
- ① `listAreaAwardPoints` · `GET /v1/analysis/areas/{eligibilityAreaId}/award-points?floorRate=&period=&baseAmountNear=` → `{ points: [{ auctionAttemptId, openedAt, aboveFloorPp, baseAmount }], meta }`.
  공개 사실(web `use cache` 밖, §2.3). 원천 `eligibility_round`(§5.2). 점이 수백(양산시 630)이라 ADR 0117 결정 1대로 그 PR에서 첫 그리기·초점 이동을 잰다.
- **조건 판 숫자 뜻:** 지난 공고 판(공고·학교 상세)은 한 줄 목록 꼴이라 칸 옆 숫자는 **그 칸을 바꾸면 남는 건수**다(§8.6). 넣을 공고와 뜻이 다르다.
- **개찰 뒤 공고 상세**(명단과 전체 분석)는 최종 부품판 문법으로 따로 설계한다(총괄 12-14). 이 절의 개찰 뒤 열은 자료·계약 자리만 잡아 둔 것이다.
- ② `getMyAuctionBidValues` · `GET /v1/me/auctions/{auctionId}/bid-values` → `{ cells: [{ businessId, cell: BidValueCell }], computedAt }`. 지금 `getMyBusinessBidValue`는
  사업장 하나씩이라 업체 10곳+에서 열 번 부른다. 셀 union은 넣을 공고 값 칸과 같은 schema(같은 family로 옮겨 공유). 이 읽기도 값 장부(사용자가 본 값, ADR 0062)를 남긴다 — `getMyBusinessBidValue`가 지금 하는 기록을 그대로 옮긴다.
- ③ `getMyAuctionOutcome` · `GET /v1/me/auctions/{auctionId}/outcome` → 사업장마다 `{ bid, result, rank, gapPp, shownValue, sameAsShown }`(성적 장부의 그 공고 몫).
- 그 밖은 지금 operation 그대로(`findAuction`·`getAuctionRoster`·`getOrganizationAuctionLedger`). `getAuctionBidPosition`·`getAuctionItemCells`는 새 화면이 쓰지 않으면
  지우는 일을 이 조각의 끝 할 일로 남긴다(쓰는 곳 grep 뒤).

**웹.** `auctions/[auctionId]/` 아래 `_head/ _placement/ _roster/ _history/ _compare/ _side/`. 개찰 전/뒤는 로더 union `{ kind: 'pre' | 'post' | 'failed' | 'roster-pending' }`가
고르고 같은 틀에 다른 칸을 꽂는다. 오른쪽 칸은 `position: sticky`(머리 69px 아래). 넓은 폭(2400+): 그림(최대 1600) | 지난 낙찰 표 | 낙찰 업체 | 값 칸 360 고정.
그림: 점 그림·값 자리 한 줄은 **inline SVG**(ADR 0117), 지역 비교 분포는 ECharts(E1 `area-distribution`).

## 6.2 학교 상세

| 칸 | 자료 | API |
|---|---|---|
| 머리: 학교 · 기관 유형 · 참가제한지역(→ 지역 상세) | `core` 기관 | 새 `getOrganizationProfile` |
| 요약 넷: 지난 12달 공고, 보통 참여, 보통 기초금액, 내 사업장 낙찰 N / 넣은 N | 장부 집계(서버 계산) | 같은 응답 `summary`(공개) + `getMyOrganizationRecord`(내 몫) |
| 지금 열린 공고(맨 위, 값 칸) | 열린 공고 | `listOpenAuctions(organization=)` — 입력에 기관 필터가 없으면 W1처럼 opt-in으로 넓힘 |
| 지난 공고 판: 조건 단추, 32, 점 그림(공고마다 낙찰 값, 내 넣은 자리) | 학교 장부 | `getOrganizationAuctionLedger` |
| 지난 공고 표(다 받기), 이 학교 낙찰 업체(이름·횟수) | 같음 | 같음(`include=winner`) |
| **이 학교에 자주 넣는 업체**(이름·넣은 횟수·그중 낙찰, 넣은 횟수 순, 6줄 + 모두 보기) | `core.bid_submission`을 이 기관·지난 12달로 | 새 `listOrganizationBidders` · `GET /v1/organizations/{id}/bidders` |
| 이 학교에서 내 성적(넣은 사업장만) | 성적 장부 | 새 `getMyOrganizationRecord` |
| 학교 위치: 주소 한 줄 + `지도에서 보기`(새 창) | `core` 기관 주소 | `getOrganizationProfile`(Q2 답) |

- 보통 참여·보통 기초금액(가운데값)은 `packages/domain`의 계산을 서버가 불러 응답에 싣는다 — web에서 가운데값을 다시 구하지 않는다(AGENTS 15, component-design "도메인 계산은 web의 층이 아니다").
- **자주 넣는 업체 목록은 투찰만 한 업체의 이름 목록이라 지금 PDR-0027 결정 3이 막는다.** 사장님 12-14 "전부 다 넣는다"에 따라 P2 새 PDR이
  결정 3의 끝 문장을 대체한다(§7.1). 그 PDR이 Accepted가 되기 전에는 D3·D4가 이 칸을 만들지 않는다. 금액·순위는 싣지 않는다(공고 상세 명단이 그 자리).
- `school.first-auction`(첫 공고 학교), `지난 12달 공고 없음`, `no-business`는 로더 union 갈래.

## 6.3 업체 상세 (새 화면 `/firms/[supplierPartyId]`)

| 칸 | 자료 | API |
|---|---|---|
| 머리: 업체 이름 · 주로 낸 지역 · 마지막 투찰일 · 이전 이름 · 내 사업장 표지 | `core` supplier_party, 업체 회차 mart | 새 `getFirmProfile` |
| 보는 범위(기간 12달/2년, 낙찰 방식·하한율 칩 — 기본은 이 업체가 가장 많이 넣은 묶음) + 요약 넷 + 근거 한 줄 | 업체 회차 mart | 같은 응답 |
| 달마다 넣은 공고와 낙찰(막대) | 같음 | 같은 응답 `months` |
| 이 업체가 넣은 값 점 그림 + 옆 분포, 하한미달 N건 따로 | 같음 | 새 `listFirmBids`(그림 점도 이 줄) |
| 넣은 공고 표(전체/낙찰만, 100줄씩) | 같음 | `listFirmBids` cursor |
| 품목 비율(맨 아래, `모름 2026-09부터 N건 중`) · 자주 넣은 학교(상위 5) · 넣은 공고를 가져간 업체(상위 5) | 같음 | `getFirmProfile` |

- 원천: ADR 0099(Proposed)의 업체 회차 mart(`firm_round_entry`)가 아직 없다. 이 화면은 그 mart가 먼저다(조각 M4) — 성수기 한 업체가 12달 수천 건(상위 업체)이라
  `core.bid_submission`을 요청마다 모으지 않는다. 인덱스 `(build_id, supplier_party_id, opened_at desc)`.
- **열리기 전 문 둘**(와이어): eaT 약관 재배포 제한 확인 · 정정 요청으로 이름 내리는 처리. 둘 다 끝나야 다른 화면에서 업체 상세로 가는 링크가 생긴다 →
  구현은 하되 링크는 runtime 플래그 뒤(Q5 답: 이번 묶음에서 만들고 링크는 문 둘 뒤). 운영자 `/admin/firms/[id]`는 그대로이고 이 화면과 자료(mart)만 같이 쓴다.
- 이용권 없음: `업체 조회 없음`. 첫 계산 전: 이름과 `아직 계산 전이에요`. 12달 0건이면 2년으로 열림. 5건 미만이면 그림 빼고 표만.

## 6.4 머리 검색 · 업체 찾기 (`/firms?q=`)

- **머리 검색 칸**(모든 화면 위): 2자 이상이면 아래로 목록(학교·업체·지역·공고번호 각 5까지). 새 operation `search` · `GET /v1/search?q=` →
  `{ schools, firms, areas, auctions }`. 지금 운영자 `searchOperatorFirms`는 운영 권한 전용이라 고객 화면이 쓰지 않는다. 학교·지역은 code value와 기관 이름 색인,
  업체는 M4 mart의 이름(이전 이름 포함). 문자열은 찾는 입력일 뿐 결과는 숫자 id로 간다(AGENTS 2).
- **업체 찾기 결과**(FS1): 이름 같은 업체 먼저(묶음 머리 `이름 같은 업체 N곳`) → 마지막 투찰 최근순, 100줄씩(상태판 ⑩). 열: 업체·주로 낸 지역·자주 넣은 학교 하나·넣은 공고·낙찰·마지막 투찰.
  새 operation `searchFirms` · `GET /v1/firms?q=&cursor=` → 200 / 429 Problem(`firm-search-quota`, 계정당 하루 횟수 — `app.firm_search_usage(principal_id, day_kst, count)`).
  사업자번호로 찾기·보이기 없음, 순위·점수 없음.
- 반응형: 1080 아래 머리 검색 칸은 둘째 줄 전체 폭, 400은 학교를 지역 아래 둘째 줄.
- 부품: 머리 검색은 shadcn `Command`(cmdk, 이미 있음 — command palette와 같은 부품)를 `Popover` 안에. 검색 칸이 늘 보이므로 단축키 팔레트와 하나로 합칠지는 S1에서 정한다.

## 6.5 조각

| 조각 | 내용 | owned path | 앞 | 병렬 | 시험 |
|---|---|---|---|---|---|
| D1 공고 상세 계약·서버 | award-points·bid-values·outcome | `packages/contracts/src/api/v1/{analysis/areas/award-points,me/auctions}*`, `apps/server/src/modules/procurement/**/{award-points,auction-bid-values,auction-outcome}*` | M1 | 계약 lane | 계약 check, 통합(사업장 10곳 셀 union, 88% `–`) |
| D2 공고 상세 화면 | `/auctions/[auctionId]` 다시 짓기 | `apps/web/src/app/(workspace)/auctions/**` | D1, E1(분포 그림·값 칸), S1~S3, K0 | D4와 병렬 | e2e auction-detail(전·뒤·명단 대기), 점 그림 키보드, sticky 칸, 디자인 리뷰 |
| D3 학교 상세 계약·서버 | profile·my-record, 열린 공고 기관 필터, `listOrganizationBidders`(P2 PDR Accepted 뒤) | `.../organizations*`, `apps/server/.../organization-*` | M0 | 계약 lane | 통합 |
| D4 학교 상세 화면 | `/organizations/[id]` fill로 다시 짓기 | `apps/web/src/app/(workspace)/organizations/**` | D3, K0, E1, S1 | D2와 병렬 | e2e school-screen, layout-width fill |
| M4 업체 회차 mart | ADR 0099를 Accepted로(문서 조각) + `firm_round_entry` + 채움 | `packages/db/src/schema/mart/firm-round*.ts`, `apps/dataplane/src/eatbid/mart/firm_round*.py` | ADR 0099 승인, M0 뒤 마이그레이션 lane | M1과 병렬(dataplane 파일 안 겹침) | pytest, 이름 바뀐 업체 |
| F1 업체 계약·서버 | profile·bids·search·searchFirms·quota | `packages/contracts/src/api/v1/{firms,search}*`, `apps/server/src/modules/procurement/**/firm-*`, `packages/db/src/schema/app/firm-search-usage.ts` | M4 | 계약 lane | 429 quota, 같은 이름 묶음 순서 |
| F2 업체 상세·찾기·머리 검색 화면 | `/firms`, `/firms/[id]`, 머리 검색 칸 | `apps/web/src/app/(workspace)/firms/**`, `shell/layout/top-bar*`·`command-palette/**` | F1, S1, N1(머리 파일 차례) | — | e2e 검색 2자·5곳·모두 보기, 플래그 꺼짐이면 링크 없음 |

## 6.6 공고 상세 값 자리 그림 — 이름표가 겹칠 때 (D2가 지킴, 총괄 12-14)

값을 받는 사업장이 여럿이면 그림 위 이름표(`낙찰 값`·사업장마다 `내 값`·`eatbid 값`)가 겹친다. 핵심 화면 시안은 이름표 줄(lane)을 늘려 피했지만
업체 이름이 길고 10곳이 넘으면 줄이 끝없이 쌓인다. 그래서 정한다:

1. **이름표 줄은 둘까지.** 값 순으로 놓고 앞 이름표와 10px 안으로 붙으면 다음 줄로, 둘째 줄도 차면 2단계로 간다.
2. **줄인다.** 긴 꼴 `{사업장 이름} 내 값 90.111%` → 짧은 꼴 `{사업장 이름 앞 8자…} 90.111%`(400 폭은 처음부터 짧은 꼴). 줄인 이름은 `title`·숨은 글로 전체를 읽는다.
3. **옆 목록으로 넘긴다.** 짧은 꼴로도 두 줄에 안 들어가면 `낙찰 값` 이름표만 그림에 남기고, 내 사업장 점에는 번호 표지(13px 숫자, 원 없음)만 단다.
   이름과 값은 옆 `내 결과` 목록이 같은 번호로 싣는다. 점에 hover·초점이면 목록 줄이, 목록 줄에 hover·초점이면 점이 함께 강조된다.
4. 배치는 그리기와 떨어진 순수 함수(`layoutDotLabels(marks, width, measureText)`)다. 같은 입력이면 같은 배치이고 화면 폭이 바뀔 때만 다시 계산한다(흔들림 0).

인수: 긴 실명 10곳 fixture(E1 소유)로 1366·1920·3840·400에서 이름표 상자 겹침 0, 줄 둘 이하, 모든 내 사업장 점이 이름표나 목록 번호 둘 중 하나를 가짐(bun 표시 모델 시험 + e2e 스크린샷).
