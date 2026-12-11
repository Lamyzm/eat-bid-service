# 0093 — 추천 값은 계정의 사업장 하나에만 내고, 사업장끼리 값을 맞춰 고르지 않는다

- Status: Deprecated
- Date: 2026-12-10
- Superseded-in-part-by: [0118](0118-every-registered-business-gets-its-own-value.md) — 결정 1·3·7을 대체한다(2026-12-11). 값은 등록 사업장
  모두가 받는다.
- Supersedes: (승인되면)
  - [ADR 0089](0089-account-pass-gates-values.md) 결정 1의 "이용권이 살아 있는 계정의 모든 사업장은 … 값을 받는다" 중 "모든 사업장" — 이
    결정부터 계정의 값 받는 사업장 하나만, 그 사업장이 넣을 수 있는 공고에서 받는다. 이용권 판정(조회 시각이 기간 안인가)은 그대로다.
  - ADR 0089 결정 4의 "나머지 사업장은 그 업체를 뺀 집 안 조율 값"(2026-12-09 사용자 결정 A)과 Consequences의 같은 내용 줄. 학습 지정
    표, 학습 업체 규칙(`learnedFirmOf`), 결정 6의 view는 그대로이며, 그 학습 업체가 곧 값 받는 사업장이 된다.
  - ADR 0089 결정 7의 `이용권 없음` 뜻과 운영자 원인 사전 — "이용권 받기 전"에 "이용권 계정의 값 받는 사업장이 아닌 사업장"이 더해지고, 그
    경우에는 입금 안내를 붙이지 않는다(결정 3). 운영자에게는 따로 구별되는 상태가 더해진다(결정 4).
  - [ADR 0076](0076-learned-pick-as-recommended-amount-engine.md) Context의 "둘 이상이면 두 장을 한 쌍으로 고른다"와 결정 6의 "같은
    워크스페이스의 다른 사업장은 학습 맞춤 업체를 뺀 나머지로 지금 계산식을 돌린 값을 받는다". 나머지는 그대로다.
  - [ADR 0090](0090-value-models-behind-one-port.md)(Proposed) 결정 5의 "ADR 0089의 값 모양(… 나머지 사업장은 … 집 안 조율 값)은 그대로다".
  - [ADR 0068](0068-bid-display-ledger.md) 결정 5(장부 이전 달의 다시 계산) — 그 규칙을 쓰는 `getMyBidReview`를 지운다(결정 7).
  - [ADR 0067](0067-morning-habit-pick-computed-on-request.md) 결정 3의 "우리 업체 제외"와 시장 공고의 "등록 사업자" — 계정의 업체 전체가 아니라
    값 받는 업체 하나다(결정 5). 단골 규칙(직전 180일 시장 공고의 30% 이상)은 그대로다.
  - 나머지(ADR 0089 결정 3의 같은 번호 여러 계정 등록 허용, 결정 5의 중복 투찰 측정, ADR 0068의 나머지 장부 결정)는 그대로다.
- 관련 작업: #557(이 결정), 제품 결정 [PDR-0014](../product/decisions/0014-one-business-per-auction.md), 기획·명세
  [`multi-business-values.md`](../product/multi-business-values.md)
- 승인: 아직 없다. 사장님 확인 목록은 #557 issue 댓글로 남긴다.
- 내림: 2026-12-11. 승인되지 않은 채 [0118](0118-every-registered-business-gets-its-own-value.md)과 전제(계정의 값 받는 사업장 하나)가
  부딪쳐 내린다. 지금 값 규칙은 [`docs/rules/value.md`](../rules/value.md)에 있다. 결정 2의 넣을 공고 목록 지역은 화면 영역에서 따로 정한다.

## Context

지금 서버는 계정에 사업장이 여럿이면 같은 공고에 여러 값을 맞춰 낸다.

- 이번 달 맞춤(`decide-market-pick.ts`)은 계정의 모든 연결 업체를 합친 시장(`linkedParties`)에서 고르고, 업체가 둘 이상이면 두 장
  (`pickOf(2)`)을 낸다. 예비 3~5순위(`spareMarketMultiples`)는 업체 수와 상관없이 늘 나간다.
- 아침 갱신(`decide-morning-habit-pick.ts`)은 계정의 모든 연결 업체를 단골(경쟁자)에서 빼고 고르며, 업체가 둘 이상이면
  `bestTickets(table, 2)`로 두 장을 낸다.
- 규칙 값(`bid-position-rule-table.ts`)은 누적 다장 설계라 대역마다 순위 셋을 낸다. 사업장별 값(`decide-business-value.ts`
  `ruleValueOf(rule, business.order)`)은 학습 업체 밖 사업장에 등록 순서번째 순위 값을 준다. 하한 90%·88% 모두다.
- 학습 업체가 아닌 사업장은 "집 안 조율 값"(`learnedPick.others`, `decide-learned-pick.ts`)을 받는다(ADR 0089 결정 4, 사용자 결정 A).
- 넣을 공고(`get-my-bid-board.ts` `rowOf`)와 공고 상세(`find-auction-bid-position.ts`)가 이 칸들을 응답에 싣는다. 화면이 일부를 그리지
  않아도 응답에는 남는다. 넣을 공고 목록은 계정 사업장 지역의 합집합으로 고르고(`boardAreas`), 값은 공고의 참가 자격을 보지 않는다.

#557은 같은 공고에 여러 사업자로 넣는 일이 법과 eaT 규정 안에 있는지 조사했다(전문:
[`multi-business-values-legal-research.md`](../product/multi-business-values-legal-research.md)). eaT 공동운영 제재는 보도로만,
입찰담합의 "사실상 하나의 사업자" 항변 배제는 2차 요약으로만 확인됐다. 결론은 PDR-0014가 적는다. 같은 공고 값을 사업장끼리 맞춰 고르는
기능과, 공고마다 받는 사업장을 도구가 고르는 기능은 변호사 의견 전에는 짓지 않는다.

이 ADR은 다섯 번 반려됐다. 반증 리뷰가 막은 것은 다음과 같다.
- 사업자번호로 계정을 저절로 묶기(남이 등록하면 값이 끊김)
- 공고마다 받는 사업장을 도구가 고르기(같은 법적 질문, 고정이 단계 사이에서 깨짐)
- "서버만 바꾼다"는 주장(운영자 화면 거짓 상태, /work 카드 사라짐, `이용권 없음` 뜻 충돌)
- 형제 사업장만 넣는 공고 줄에 받는 사업장 값 내기
- 집 단위 시장이 남은 아침 갱신
- 학습 업체와 따로 선 "받는 사업장" 규칙(view와 갈림, 지정 표 제약, 새 값 상태가 필요함)

이 버전은 새 개념을 만들지 않는다. 받는 사업장은 지금의 학습 업체이고, 형제 사업장의 공고는 목록 지역으로 걸러낸다.

## Decision

1. **계정의 값 받는 사업장은 지금의 학습 업체이고, 공고와 상관없이 정해진다.** 새 표를 만들지 않는다.
   - **받는 사업장은 서버 규칙이 이용권과 상관없이 정한다.** 업체로 이어진 사업장이 있으면 `learnedFirmOf`(학습 지정이 이 계정의 등록 업체로
     이어지면 그 업체, 아니면 업체로 이어진 첫 등록 사업장)의 등록 사업장이다 — 업체 id는 계정 안에서 등록 사업장 하나로만 이어지므로 등록
     사업장 id로 옮긴다. 이어진 사업장이 하나도 없으면 첫 등록 사업장(등록 시각, 같으면 등록 id)이고 규칙 1순위 값을 받는다.
   - `app.learned_pick_value_target`(ADR 0089 결정 6의 view)는 그중 **이용권 계정**의 받는 사업장(업체 연결이 있는 것)만 낸다. dataplane 학습 계산
     대상과 운영자 상태가 이 view를 읽는다. 업체 미연결 계정은 view에 줄이 없고 운영자 화면은 지금처럼 `unobserved`가 먼저 보인다.
   - view와 서버를 묶는 통합 시험(`learned-pick-value-target.integration.test.ts`)에 두 갈래를 넣는다: 업체 미연결 계정, 이용권 없는 계정
     (받는 사업장과 `businessAreas`는 있고 view 줄은 없음).
   - **알고 받아들이는 흔들림:** 업체로 이어진 사업장이 없던 계정에서 사업장 하나가 처음 이어지면, 또는 번호 연결 결정(`administer-number-link.ts`)이
     다른 계정의 지정을 닫으면, 받는 사업장이 운영자 행위 없이 바뀔 수 있다. 지금도 학습 업체가 같은 이유로 바뀐다. 사업장이 둘 이상인 계정은
     온보딩에서 지정을 남기게 하고(#560), 지정 없는 다사업장 계정은 운영 화면에 보인다(결정 4). 사업장 기준 지정 표로 바꾸는 일은 이 흔들림이
     실제로 생길 때 따로 정한다.
   - 판정은 procurement의 함수 하나(지금 값을 고르는 `decideForWorkspace`·`businessValueFor` 앞)가 소유하고 넣을 공고, 확장 값 조회
     (`getMyBusinessBidValue` — 웹 공고 상세도 이것을 쓴다), 공고 상세 금액(`getAuctionBidPosition`)이 거친다. 운영자 업체 둘러보기는 업체 하나
     기준이라 이 판정과 상관없고, 결정 5의 한 장만 따른다.
2. **넣을 공고 목록은 받는 사업장의 지역으로 고른다.** 지금은 계정 사업장 지역의 합집합(`boardAreas`)이라 형제 사업장만 넣는 공고 줄에도 값이
   나간다. 바뀐 뒤에는 받는 사업장의 지역(우리가 지난 12달 투찰에서 관측한 코드, 없으면 운영자 값 — eaT 참가 자격 그 자체가 아니다)만 쓰고,
   공고 참가제한지역 코드와 하나라도 겹치면 목록에 든다(지금과 같은 맞추기).
   - 응답의 `businessAreas`는 받는 사업장 하나만 싣는다(이용권과 상관없이). 계약 설명(`bid-board.response.ts`의 "사업장마다의 지역")도 고친다. 그래서 web(`load-work-page.ts`)은 받는 사업장의 지역이 `unset`이면 지금의 확인 중 화면
     (`business-checking`)으로 가고, 형제 사업장의 `unset`은 "확인 중" 줄로 뜨지 않는다.
   - 관심 지역 갈래(`areaBasis: "preference"`, 옛 클라이언트)는 목록을 고객이 정한 관심 지역 그대로 두되 값 칸은 결정 3·5를 따른다. 이 갈래는
     조각 4에서 지운다.
   - 새 값 상태는 만들지 않는다. 확장과 공고 상세는 로그인·선택한 사업장 기준이라 받는 사업장이면 자기 공고의 값을 받는다.
3. **값 받는 사업장이 아닌 사업장은 이용권 밖이다.**
   - 넣을 공고의 사업장 칸은 `no-pass`, 확장 값은 새 꼴(`include=business-value`)이면 `valued` 안의 `no-pass`, 옛 꼴이면 `business-not-enabled`다.
     웹과 확장이 이미 `이용권 없음`으로 그리는 상태다.
   - `no-pass`의 뜻이 넓어진다. 계약 설명(`bid-board.response.ts`·확장 응답 TSDoc)과 상태 사전 문서(`docs/product/state-words.md`)를 같은 변경에서
     고친다. 지금 `value.pass-waiting`의 입금 안내 줄(`PASS_LINES`)을 그리는 화면은 없다(web·확장 모두 제목만). 그 줄을 그리는 소비자가 생길 때,
     응답에 두 경우를 가르는 칸을 더하고 사전이 이용권 계정에는 입금 안내를 붙이지 않게 한다 — 그 전에는 고칠 코드가 없다.
   - 운영자 원인 사전(`packages/state-words/src/operator-reasons.ts`, 지금 서버가 내는 코드가 아니라 사전)도 가른다: 이용권이 없으면 지금의
     `pass.waiting`(할 일 "이용권 발급"), 이용권 계정의 범위 밖 사업장이면 새 코드(할 일은 기존 말 "학습 업체로 정하기"). 바뀐 뒤 나올 수 없는
     `value.formula`의 `not-learned-firm` 갈래는 새 코드로 바꾼다.
4. **운영자 고객 화면의 사업장 줄은 값 받는 사업장을 가린다.** 지금 상태(`learned`·`formula`)는 옛 스위치 표(`app.learned_pick_enablement`,
   `operator-customer-queries.ts`)에서 읽어 서버 값과 이미 어긋날 수 있다. account 모듈의 고객 쿼리가 결정 1의 view를 읽어 받는 사업장이면
   `learned`, 아니면 새 상태 "값 받는 사업장 아님"을 낸다(계약 enum과 web 라벨, 라벨 글은 #558). view를 읽으므로 account가 procurement 코드에
   기대지 않는다. 옛 web은 strict 응답에서 모르는 enum을 거부하므로 contracts·web이 먼저, 서버가 뒤다.
5. **같은 공고에 값은 한 장이고, 시장은 받는 업체 하나다.**
   - 맞춤: `supplierPartyIds = [받는 업체]`로 고르고 `positions` 1개, `spares` 0개, `linkedBusinesses` 1. 받는 사업장이 업체로 이어지지 않았으면
     지금처럼 맞춤이 닫히고(`no-linked-business`) 규칙 1순위만 남는다.
   - 아침 갱신: 시장 회차와 단골 빼기를 받는 업체 하나로 한다. 결과는 1장(`bestTickets(table, 1)`).
   - 규칙: `positions`는 1순위 하나. 사업장별 값은 받는 사업장에 1순위만.
   - 학습: `learnedPick.others`는 `null`.
   - 모두 지금 스키마 안이다(`positions` `min(1)`, `spares`·`others` 비울 수 있음).
   - **방법 version 셋을 모두 올린다.** `MARKET_POSITION_PICK`, `MORNING_HABIT_PICK`, `BID_POSITION_RULE`. 근거와 계산 뜻이 바뀌므로 판으로
     밝힌다(AGENTS 7) — 근거 칸이 표 안 상수(`market-position-pick-table.ts`·`morning-habit-pick-table.ts`의 `evidence`, `bid-position-rule-table.ts`의 `holdout`)이고 지금은 두 장 기준이라(표 머리 주석, `holdout.tickets: 2`) 한 장 근거로 표가
     바뀌고, 맞춤 시장(ADR 0067·PDR-0008의 "등록 사업자")과 아침 갱신의 단골 빼기("우리 업체")가 받는 업체 하나로 줄어 업체 둘 이상인 계정의
     한 장 값도 달라진다. 업체 하나인 계정도 판·업체 열이 바뀌고, 규칙 줄은 지금 업체 수와 상관없이 1번·2번을 남기므로(`ruleDisplayEntry`) 2번 칸도 빠진다. 파장:
     - 화면 장부는 판이 grain에 있어 배포 뒤 내보낸 값이 새 줄이 된다.
     - 운영자 업체 장부(`get-operator-firm-ledger.ts`)가 지난 달 맞춤 한 장에 붙이는 판 표시가 바뀐다(상수를 참조해 시험은 그대로).
     - 판 문자열을 단언하는 서버 시험 두 파일을 고친다: `auction-bid-position.e2e.test.ts`(규칙·맞춤·아침 갱신 판 셋),
       `find-auction-bid-position.test.ts`(아침 갱신 판). e2e의 두 장 단언(`holdout.tickets: 2`, 아침 갱신 근거 길이)도 함께 고친다. `find-floor-lines.test.ts`의 같은 날짜 문자열은 예정가격 분포 판이라 바꾸지 않는다.
       판 이름이 박힌 글(`bid-position-rule.test.ts`의 describe 제목, web `__fixtures__/bid-board.ts`의 "서버 규칙 2026-10-10판" 주석)도 함께 고친다.
   - **맞춤·아침 갱신·규칙 줄에도 장부 업체 열을 채운다.** 이 값들이 계정 전체가 아니라 받는 사업장 하나에 보이게 되므로, 업체로 이어진 받는
     사업장이면 그 업체를 `supplier_party_id`에 남긴다. 받는 사업장이 바뀌는 흔들림(결정 1)도 장부에서 가를 수 있다. 열·unique 키는 이미 있어
     마이그레이션은 없다. 쓰기 경로 셋을 함께 바꾼다 — `boardDisplayEntries`(/work), `positionDisplayEntries`(공고 상세),
     `decide-business-value.ts`의 `businessValueLedgerEntries`(사업장 값·확장 패널, 지금 "규칙 줄은 계정 줄 하나"로 업체를 비움). 하나라도
     비우면 같은 공고의 같은 값이 업체가 빈 줄과 채운 줄로 갈린다. `AuctionBidPositionRecord`·`MyBidBoardRecord`에는 받는 업체가 없으므로
     레코드나 함수 인자에 싣는다. 같은 뜻을 적은 주석(`packages/db/src/schema/app/bid-display-records.ts`의 `supplierPartyId`,
     `BidDisplayEntry` TSDoc, `businessValueLedgerEntries`)도 고친다. 배포 뒤 업체가 빈 줄은 "업체로 이어지지 않은 받는 사업장"이고, 배포 전의
     "계정 전체에 보인 값"과는 판(`method_version`)으로 가른다.
   - **근거도 한 장 기준이다.** 맞춤 `evidence`(계약 `.min(1)`, 값은 상수 `MARKET_POSITION_PICK.evidence`)·아침 갱신 근거·규칙 근거는 지금 두 장
     성적이다. 구현 조각이 한 장 검증 성적을 계산해 같은 칸에 싣는다. 맞춤 근거 네 칸(`expectedWins`·`currentExpectedWins`·`lotteryExpectedWins`·`ruleExpectedWins`)은 모두
     두 장 기준이라(`currentExpectedWins`는 두 업체가 실제로 낸 금액, `lotteryExpectedWins`는 2/(경쟁 수+2), `ruleExpectedWins`는 규칙 2026-10-10판)
     네 칸을 함께 한 장으로 다시 잰다. `currentExpectedWins`는 받는 업체 하나가 실제로 낸 금액으로 정의한다. 한 장 성적을 내지 못하면 그 조각을 배포하지 않는다(계약을 바꾸지 않기 위해).
6. **/work 이달 값 카드는 값 받는 사업장 하나로 선다.** 지금 `serverMonthValues`는 모든 90% 줄의 모든 사업장 칸이 `market-pick`일 때만 카드를
   세운다(`monthly` 판정과 `value === null` 검사 둘 다). 바뀐 판정은 "기초금액이 있는 90% 줄(`based`) 전체에서 `no-pass`가 아닌 칸이 하나 이상 있고 그 칸이 모두 `market-pick`"이다
   — 빈 집합에서 참이 되지 않게. 판정을 고치지 않으면 바뀐 뒤 사업장이 둘 이상인 계정은 다른 칸이 `no-pass`라 카드가 사라진다. `no-pass` 칸을 판정에서 빼고 받는
   사업장 칸으로 판정한다. 받는 사업장이 학습 값(공고마다 다름)을 받으면 지금처럼 카드 없이 줄마다 값이다. 이용권 없는 계정(모든 칸
   `no-pass`)은 카드가 서지 않는다. 카드에는 형제 사업장의 `이용권 없음` 칸이 지금처럼 남는다(`rowValueTexts`는 모든 사업장을 돌려준다). 사업장 목록을 못 읽을 때의 순번 대체(`load-work-page.ts`가 `linkedBusinesses` 수로 순번 사업장을 만듦)는
   `linkedBusinesses`가 1이 되므로 첫 줄의 `businessValues` 길이(줄이 없으면 1)를 쓰게 바꾼다. `businessAreas`가 한 줄이 되면 `uncheckedNames`·
   `checkingSome`(일부 사업장 확인 중 줄)은 나올 수 없으므로 조각 4에서 지운다.
7. **복기 두 경로는 이렇게 다룬다.**
   - **성적 화면 `/review`(`getBusinessAuctionLedger`):** 화면 장부가 아니라 업체 단위로 미리 계산한 학습 값(`LearnedPickReader`, 하한 90% 공고만)을
     읽는다. 옛 스위치 표(`app.learned_pick_enablement`)의 업체별 구간(`insidePass`) 안의 줄은 eatbid 값으로, 구간 밖의 줄은 web이 늘 붙이는
     `include=before-pass`로 "이용권 전" 값으로 싣는다(`beforePassOf`). 이용권 전 값은 그 공고 전에 미리 계산해 둔 값이라 다시 계산(ADR 0068 결정 5)과
     다른 원칙이다. 형제 사업장은 학습 대상 view에 없어 그 업체의 학습 값이 계산되지 않으므로 보통은 값이 생기지 않는다. 반례 — 같은 업체를
     다른 계정이 받는 사업장으로 두어 학습 값이 계산되면, 이 계정의 `/review`에도 그 값이 구간 안이면 eatbid 값으로, 밖이면 이용권 전 값으로
     보인다. 이 반례와 `insidePass`·before-pass가 옛 스위치 표를 읽는 문제는 이 결정 전부터 있던 문제라 따로 issue로 다룬다(구간을 계정 이용권과
     받는 사업장으로 바꾸기).
   - **지난 달 복기 응답(`getMyBidReview`):** web·확장·e2e·tools에 소비자가 없다. 이 응답은 /work와 같은 판정 use case를 주입받고 전국 규칙을
     두 자리로 다시 계산하므로, 판정을 바꾸는 조각 2가 배포되면 두 장 값에 새 판정의 판이 붙는다. 그래서 조각 2와 같은 배포에서 operation 계약과
     함께 지운다(endpoint 검사에는 baseline이 없어 지우기만 하면 된다). 화면이 다시 필요해지면 그때 받는 업체 기준 회차와 한 장 다시 계산으로
     새로 정한다. ADR 0068 결정 5(장부 이전 달은 지금 규칙을 다시 돌린 값으로 보이고 밝힌다)는 원문이 복기 일반에 걸린 규칙이지만 고객 복기의
     구현은 이 응답 하나였으므로 효력을 잃는다. 제품 쪽 대체(PDR-0008 결정 7의 장부 대조·월별 대조·다시 계산·JSON 보고서)는 PDR-0014가 적는다.
     운영자 업체 장부(`get-operator-firm-ledger.ts`)가 지난 달 맞춤을 지금 계산식으로 다시 계산하는 것은 운영자 화면이라 그대로 남는다.
     그 뒤 화면 장부를 읽는 제품 코드는 없고, 장부는 쓰기만 이어진다(감사·뒤의 복기용).
   - 화면 장부의 규칙 줄은 배포 뒤부터 한 장이다.
8. **공고마다 받는 사업장을 고르는 구조는 두지 않는다.** 받는 사업장 표, 계정 묶음, 지역 지정, 새 응답 상태가 여기에 든다. PDR-0014 결정 5에
   따라 변호사 의견 뒤 새 ADR로 정한다. 그때의 설계 초안(3번째 버전)은 기획서 §9에 남긴다.
9. **계정 사이는 판정 밖이고 운영으로 맞춘다.** 같은 사업자번호를 여러 계정에 등록해도 막지 않는다(ADR 0089 결정 3). 운영자가 한 집으로 아는
   계정들은 PDR-0014 결정 4대로 사업장을 빼서 값 받는 사업장을 하나로 맞춘다. 지금 있는 감시는 운영자 고객 화면의 같은 번호 표시
   (`sameNumberWorkspaceIds`)뿐이다. ADR 0089 결정 5가 정한 "한 고객 안 중복 투찰" 측정은 아직 짓지 않았다. 고객 단위로 그 기록을 남길지는
   변호사 질문에 더해 정한다.

## Consequences

- 업체를 둘 이상 등록한 계정에서 받는 사업장이 아닌 쪽은 `이용권 없음`이 되고, 넣을 공고 목록은 받는 사업장 지역의 공고만 남는다.
- 학습 업체의 뜻이 "학습 값을 받을 업체"에서 "계정의 값을 받을 사업장"으로 넓어진다. 개념은 하나로 남는다.
- 걷히는 코드: `decide-market-pick.ts`의 두 장·예비 경로, `decide-morning-habit-pick.ts`의 두 장과 집 단위 단골 빼기, 규칙 값의 등록 순서별
  순위, `decide-learned-pick.ts`의 집 안 조율 값과 그 시험. 연구 대조(parity) 시험은 한 장만 남긴다.
- 바뀌는 곳: 서버(판정·응답·목록 지역·근거·방법 version 셋, `getMyBidReview` 제거), contracts(`getMyBidReview` operation 지우기, 운영자 상태 enum 하나, `no-pass`·`businessAreas` 설명), web(/work 카드
  판정·순번 대체, 운영자 라벨), `packages/state-words`(운영자 원인 사전)와 상태 사전 문서, account 고객 쿼리. DB 구조·데이터와 확장은 바뀌지 않는다.
- 계정 사이는 운영자가 아는 집에만 걸린다.
- `getMyBidReview`가 지워지면 화면 장부(`app.bid_display_record`)를 읽는 제품 코드가 없다. 쓰기는 그대로 이어지고, 복기를 다시 짓는 결정이 reader를 정한다.
- 연구 실험실의 집 단위 값(H-coord, ideas I-043)은 제품 후보가 아니다.

## Rejected alternatives

- **같은 사업자번호로 계정을 저절로 묶는다(2번째 버전):** 공개 번호라 남이 등록하면 고객의 값이 끊기고 다른 계정의 업체명과 배분이 보인다.
- **지역마다 받는 사업장을 운영자가 정한다(2번째 버전), 서버가 공고마다 자격으로 골라 표에 고정한다(3번째 버전):** 누가 어느 공고에 넣을지
  도구가 정하고 기록한다. 3번째 버전은 단계 사이에 고정이 깨지고 지역 미정 사업장·정정공고를 잘못 묶었다.
- **받는 사업장을 새 규칙(등록 순서)으로 정하고 학습 지정을 데이터 마이그레이션으로 고정한다(5번째 버전):** 학습 업체와 받는 사업장이라는
  두 개념이 생겨 view와 갈리고, 지정 표의 cause CHECK·principal 제약 때문에 DDL과 거짓 기록이 필요했다. 업체로 이어지지 않은 사업장은
  지정할 수도 없다.
- **받는 사업장이 넣을 수 없는 공고 줄은 값 없음으로 답한다(5번째 버전):** 맞는 값 상태가 없고(`no-pass`는 거짓, `not-offered`는 확장이
  "계산 전"으로 그림), /work 카드가 다시 사라지며, 확장·상세 경로에 지역 입력이 없다. 목록 지역을 좁히는 결정 2로 대신한다.
- **판정 없이 화면에서만 다른 사업장 값을 숨긴다:** 응답에 값이 남는다. 지금 `rowOf`가 그 상태다.
- **받지 않는 사업장을 `not-offered`로 답한다:** 지금 확장이 값 없는 칸을 "계산 전"으로 그려 오지 않는 값을 기다리게 한다(상태 사전 사용자
  결정 E2).
- **사업장마다 각자 혼자일 때 값을 같은 공고에도 낸다:** 같은 공고에 여러 사업장으로 넣는 일을 값으로 돕는다. 같은 시장이면 값이 겹쳐 이득도
  없다는 연구 결과가 있다.
