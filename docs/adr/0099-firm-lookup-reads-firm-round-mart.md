# 0099 — 업체 조회는 밤마다 한 번 만드는 공고×업체 이력 mart에서 읽고, 업체의 URL 정체성은 `supplier_party_id`다

- Status: Accepted
- Accepted: 2026-12-14(#935 — 성수기 크기·시간 측정이 Consequences의 문을 지남)
- Date: 2026-12-10
- Supersedes: 없음
- 예외: 개찰 하루 응답 `getOpeningDay`는 낙찰 업체 이름을 싣지만 결정 6의 이용권 판정을 걸지 않는다. 그 대신 최근 366일만 연다
  ([ADR 0134](0134-reserve-price-draw-and-opening-day.md) 결정 6).
- 부분 대체: 결정 6이 이용권 판정을 걸라고 한 응답 다섯 가운데 명단(`getAuctionRoster`, `listAuctionRosters`)은
  [ADR 0145](0145-opening-rosters-do-not-ask-for-a-pass.md)가 바꿨다. 명단은 이용권을 묻지 않는다. 나머지 넷과 업체 검색·상세는 그대로다.
- 부분 대체: 결정 3의 "그날 밤 빌드까지 어긋날 수 있다"와 Consequences의 "업체 상세의 숫자는 전날 밤 빌드까지다"는
  [ADR 0141](0141-firm-rounds-read-fresh-collections.md)이 바꿨다. 업체 상세와 `자주 넣는 업체`는 build 뒤에 수집한 공고까지 읽는다.
- 함께 보는 결정: [ADR 0034](0034-mart-build-identity-and-atomic-activation.md)(build 원장·원자적 활성화·partition 처방),
  [ADR 0060](0060-history-marts-on-schedule.md)(과거 기록 mart는 예약 빌드), [ADR 0061](0061-record-scoped-exclusion.md)
  (제외 원장), [ADR 0063](0063-supplier-label-lives-on-the-submission.md)(업체명은 투찰 행에),
  [ADR 0074](0074-bid-value-shows-base-relative-percent.md)(값은 기초금액 대비 %), [ADR 0089](0089-account-pass-gates-values.md)(이용권),
  [PDR-0020](../product/decisions/0020-other-firms-names-and-history-are-shown.md)(보이는 것과 안 보이는 것)
- 관련 작업: #554, 설계 [`docs/product/firm-lookup.md`](../product/firm-lookup.md)

## Context

PDR-0020은 이용권 고객에게 다른 업체의 이력을 보이는 업체 상세를 연다. 한 화면이 한 업체에 대해 다음을 모두 센다.

- 기간(12달·2년)과 `(낙찰 방식, 하한율)` 묶음으로 거른 넣은 공고·낙찰·낙찰 값 가운데·평균 참여
- 월별 막대, 값 점 그림과 옆 분포, 자주 넣은 학교, 넣은 공고를 가져간 업체, 품목 비율
- 넣은 공고 표(커서 페이지, 학교 거르기, 줄마다 하한선·낙찰 값·낙찰 업체)

core를 그때그때 읽는 방법을 운영 DB에서 쟀다(2026-12-10, 읽기 전용). `core.bid_submission`은 공고의 개정본마다 명단을 다시 쌓는다.
2026-11에는 공고 14,734건에 8,284,000행으로, 공고·업체 한 쌍당 약 8.7행이다. 가장 큰 업체 하나(36달 공고 13,695건)의 월별 집계가
따뜻한 캐시에서 2.80초, 처음 3.71초였다. 그 질의는 공고의 최신 개정본 대신 그 업체 행의 최신을 골라 실제보다 가볍다. 묶음·기간을
바꿀 때마다 개정본 정리·단위 변환·낙찰 판정을 다시 하는 구조가 문제다.

낙찰자는 이미 `mart.org_round_summary`가 판정한다. 그런데 그 mart는 하루 네 번 다시 만들어지고, 다른 mart와 섞어 읽으면 빌드 시각이
달라 같은 공고의 낙찰자가 화면마다 어긋날 수 있다. 같은 buildId 강제는 PDR-0006이 기각했다.

## Decision

1. **과거 기록 mart 둘을 더한다.** build 원장·원자적 활성화·보존을 따른다(ADR 0034).
   - `mart.firm_round_entry`: 공고(`auction_attempt_id`)×업체(`supplier_party_id`) 한 줄. 그 공고의 최신 개정본 명단 기준,
     개찰 최근 **24달**. 기초금액 대비 %, 낙찰 방식, 하한율, 결과(낙찰·하한 위·하한미달·유찰·결과 모름), 개찰 뒤 하한선, 구매기관,
     명단 크기, 그 행의 `supplier_label`, 그리고 **그 공고의 낙찰 업체와 낙찰 값**을 든다. 품목은 다리표 `mart.firm_round_item`이다.
   - `mart.firm_directory`: 관측한 모든 업체 한 줄(24달 창 밖 업체 포함). 최신 상호와 이전 상호(마지막 관측일), 주로 낸 지역(PDR-0027 규칙, 정하지 못하면 null),
     자주 넣은 학교 하나, 마지막 투찰일, 최근 12달 넣은 공고·낙찰 수.
   두 표 모두 core에서 언제든 다시 만들 수 있는 파생물이다(AGENTS 1). 기준정보 테이블에 분석 값을 넣지 않는다(AGENTS 7).
2. **최신 개정본 고르기와 낙찰 판정은 한 규칙이다.** 최신 개정본은 `org_round_summary`와 같은 `latest_revision_order` 조각으로 고른다
   (`observation_id desc, auction_revision_id desc`, ADR 0065). 규칙을 바꾸면 두 mart가 함께 바뀐다. `firm_round_entry`의 낙찰 업체·낙찰 값은
   `org_round_summary`와 같은 SQL 조각으로 같은 빌드 안에서 계산하고,
   두 mart가 같은 공고에 같은 낙찰자를 내는지 시험한다. 결과 판정의 권위는 eaT 결과 상태 값이고 판정은 dataplane에만 둔다. 웹의
   대체 규칙(`winnerOrdinal`)을 업체 상세에 쓰지 않는다. 격리된 관측은 세지 않고 빌드 제외 원장에 남긴다(ADR 0061). 학교 페이지가 쓰는
   기관별 장부는 지금 `하한 위 최저`로 낙찰을 정해 이 판정과 갈릴 수 있다. 그 장부에 업체 링크를 거는 단계에서 같은 판정으로 맞춘다.
3. **빌드는 밤마다 한 번이다.** 같은 WorkflowTemplate에 entrypoint `firm-marts`를 더하고 CronWorkflow가 매일 21:30에 부른다(AGENTS 9).
   20:40 `history-marts`와 21:10 학습 맞춤 값(`learned-pick-values`, 같은 mutex)이 끝난 뒤이고, 우선순위는 학습 맞춤 값보다 낮다 — 밤에
   넣는 사장님의 우리 값이 먼저다. 30분은 다른 예약이 쓰지 않는 칸이다. 정시 수집 마지막 회차(19:50) 뒤라 그날 개찰 결과가 모두 들어간다. 업체 상세는 마감 전날 밤에
   쓰이므로 그날 낮 개찰까지 담아야 한다. mutex는 같은 `eatbid-mart-build`다. `history-marts`의 mart 목록(ADR 0060 결정 2)은 바꾸지 않고,
   ADR 0060에는 예약 하나를 더한다는 줄만 Accepted 때 더한다. 공고 상세의 "이 학교 지난
   낙찰"과 "이 학교에 자주 넣은 업체"도 이 mart에서 읽는다 — 두 표와 거기서 들어가는 업체 상세가 같은 빌드의 숫자를 보인다. 실시간 명단과
   하루 네 번 만드는 학교 페이지와는 그날 밤 빌드까지 어긋날 수 있다.
4. **업체의 URL·링크 정체성은 `supplier_party_id`(숫자)다.** 화면 경로는 `/firms/{supplierPartyId}`이고 이름으로 된 경로·조인을 만들지
   않는다(AGENTS 2).
5. **공개 operation.** `firms` resource에 `searchFirms`, `getFirmSummary`, `getFirmMonthly`, `getFirmRatePoints`, `getFirmCounterparts`,
   `listFirmRounds`, `auctions` resource에 `getAuctionOrganizationHistory`(v1에 `organizations` resource가 없고, 계약 이름은 기관이다 — AGENTS 5). method·path·schema·
   `operationId`는 `packages/contracts`의 resource operation이 소유한다(AGENTS 19). 모든 응답은 범위와 근거(`sampleSize`, 기간, `buildId`,
   `calcVersion`, `computedAt`)를 싣는다(AGENTS 7). 커서는 `buildId`에 묶이고 활성 빌드가 바뀌면 409다. 기존 응답에는 key를 더하지 않고,
   학교 페이지의 업체 ID와 닫힌 업체 표지는 opt-in include로만 싣는다. 기관별 장부의 `include`는 지금 한 값짜리 literal이고
   query가 strict라, 값을 더할 때는 server를 먼저 배포한다(새 web이 옛 server에 새 값을 보내면 400).
6. **권한.** 세션·소유권은 403이다. 이용권이 없으면 200 결과 union의 `no-pass`로 알린다(기존 `bid-board` 응답과 같은 어휘). 다른 업체 이름을
   내보내는 기존 고객 응답은 다섯이다(명단, 기관별 장부 `include=winner`, 분석 이력 `winner`, 심화 분석 지역 업체 표, 복기 `winner`;
   목록은 `firm-lookup.md` §7.2). 업체 상세를 열기 전에 다섯 모두에 이용권 판정과 닫힘 처리를 건다. 이용권 없는 계정의
   사이트는 `내 계정`만 열리므로 화면 입구는 없다. 운영자는 이용권과 상관없이 읽는다. 운영자 업체 둘러보기(#251)의 operation과 화면은
   그대로 운영자 전용이다. 고객 검색은 업체 이름만 받고 사업자번호는 받지도 싣지도 않는다(번호→상호 연결을 만들지 않는다).
   이름 검색에는 결과 수·계정당 횟수 한도와 검색 기록(90일 보관)을 둔다.
7. **정정 요청으로 닫는 것은 `app`의 운영자 기록이다.** 운영자가 본인 확인(사업자등록증 번호와 그 업체의 사업자번호 코드 일치) 뒤 업체 하나를
   닫으면 `app`에 한 줄(업체 ID, 사유, 확인 방법, 처리자, 시각)을 덧붙인다. 되돌리기도 새 줄이다. 등록증 사본은 대표자 개인정보가 있어
   보관하지 않는다. 닫힘은 **이름을 내보내는 모든 고객 응답**과 명단 캐시에 같은 배포로 들어간다 —
   업체 상세·검색은 막고, 명단·학교 페이지·지난 낙찰·지도의 이름 자리는 `withheld` 꼴로 싣는다. 이 처리가 모든 노출에 들어가기 전에는
   업체 상세를 열지 않는다. core·mart의 사실은 지우지 않는다(AGENTS 1·3).

## 구현에서 정한 것(2026-12-14, #935)

`firm_round_entry`와 밤 예약을 먼저 만들었다. 결정에서 벗어나거나 결정이 정하지 않은 것을 적는다.

- **표는 `firm_round_entry` 하나다.** `firm_directory`와 품목 다리표 `firm_round_item`은 이번 조각에 없다. 품목은 그 공고의 품목이
  하나일 때만 `item_class_code_value_id` 열에 싣고 여럿이면 null이다. 업체 이름 검색(`searchFirms`)은 이 표의 `supplier_label`을 훑으면
  수천만 줄이므로 `firm_directory`가 그 operation보다 먼저 와야 한다.
- **결과 갈래는 다섯 값이다.** `awarded`, `above-floor`, `below-floor`, `not-awarded`(낙찰 결정 없음), `unknown`(하한율이나 예정가격을
  관측하지 못함). 낙찰 업체 열과 결과가 서로 맞물리는지는 표 CHECK가 막는다.
- **낙찰자는 회차 요약과 같은 규칙을 같은 core에서 따로 계산한다.** 결정 2가 말한 공유 조각은 최신 개정본 고르기(`latest_revision_order`)
  하나이고, 낙찰 판정은 "최신 개정본에 붙은 낙찰 결정"이라는 한 줄짜리 조인이라 조각으로 뽑지 않았다. 같은 낙찰자를 내는지는 통합
  시험이 두 build를 같은 core에서 만들어 맞대어 본다.
- **한 업체가 한 공고에 여러 번 낸 투찰은 한 줄이다.** 낙찰된 투찰 → 원천 순위 → 명단 순번으로 대표 하나의 값을 싣고 낸 수를
  `submission_count`로 둔다.
- **개찰이 공고보다 45일 넘게 늦은 회차는 싣지 않는다.** 회차 요약이 격리하는 것과 같은 판정이다(EAT-199). 이 표에는 격리 사유 열이
  없어 남기면 관측된 사실로 세진다.
- **색인은 PK와 기관 쪽 하나다.** PK `(build_id, supplier_party_id, opened_at, auction_attempt_id)`가 업체 쪽 범위 읽기를 겸한다.
- **예약은 매일 21:36 KST다.** 21:30은 자물쇠 풀기 예약이 쓰는 분이라 옮겼다. 같은 mutex, priority 25(학습 맞춤 값 30보다 낮음).
  CLI는 `build-history-marts --set firm`으로 과거 기록 예약과 입력 고르기를 함께 쓴다. 보존은 3시간이다 — 하루 한 번 빌드라 직전 사본이
  다음 빌드 전에 회수되어 빌드 중에도 사본 둘만 함께 있다.

- **같은 build가 업체마다 12달 합계도 센다.** [ADR 0157](0157-firm-period-summary-and-operator-firm-list.md)의 `mart.firm_period_summary`다. 운영자 업체 목록이 읽는다.

## Consequences

- **크기 측정(2026-12-14 13:40 KST, 운영 DB 읽기 전용).** 채우기 SELECT를 그대로 돌려 셌다(쓰지 않고 ROLLBACK). 1,640만 행, 업체 6,244곳,
  공고 287,709건, 행 데이터(`pg_column_size`) 2.75GB, SELECT 2분 7초였다. 사본 하나는 heap 약 3.0GB에 색인 둘 약 1.5GB를 더해
  **약 4.5GB(추정)**, 빌드는 쓰기·색인을 더해 **10분 아래(추정)**다. 문 둘을 지나므로 24달을 유지한다. 크기 문과의 여유가 얇아,
  첫 운영 빌드 뒤 `pg_total_relation_size`로 실측해 5GB를 넘으면 기간을 12달로 줄인다(새 `calc_version`).
- **크기 추정(측정 전).** 공고·업체 쌍은 12달에 8,515,482개(실측)라 24달은 약 1,700만 행이다. 열이 늘어 행당 약 150바이트(튜플 머리 포함)로
  보면 heap 약 2.6GB, 색인 둘(`(build_id, supplier_party_id, opened_at)`, `(build_id, organization_id, opened_at)`)을 더해 사본 하나 약 3.5GB다.
  보존 기본값이 하루라(`DEFAULT_RETENTION`), 빌드 중에는 짓는 사본·활성 사본·아직 회수되지 않은 직전 사본 셋이 함께 있을 수 있어
  최대 약 10.5GB다. 빌드 중 WAL과 지운 뒤 bloat도 생긴다. 운영 DB는 2026-12-10에 67GB다.
- **Accepted 전 크기 문.** 구현 단계 2가 운영과 같은 크기의 자료(backfill 환경)에서 첫 빌드를 돌려 행 수·시간·사본 크기·WAL을 잰다.
  사본 하나가 5GB를 넘거나 빌드가 10분을 넘으면 기간을 12달로 줄인다. 10분은 사장님이 쓰는 밤 시간에 단일 노드 DB를 오래 누르지 않으려는
  문턱이다. 입력 쪽도 잰다 — 24달치 투찰 행은 공고·업체 한 쌍당 여러 행이라 매일 1억 행 안팎을 읽을 수 있다(추정). 그래도 넘치면 partition·부분 다시 빌드가 필요한데, ADR 0034는 mart 전체 빌드만 두고 partition은 `org_round_summary`의 연도
  단위만 예고했으므로 그것은 새 ADR로 정한다. 2026-12-14 측정이 문을 지나 Accepted로 올렸다(위 크기 측정).
- 업체 상세의 모든 칸이 업체 하나의 mart 행(12달 99% 업체가 5,554건이라 대부분 24달 1만 행 남짓, 위 1% 약 56곳은 그보다 많다)에서 그 자리에서 계산된다. 묶음·기간 거르기가 표를 늘리지 않는다.
- 업체 상세의 숫자는 전날 밤 빌드까지다. 오늘 낮 개찰은 오늘 밤 빌드에 들어간다.
- 품목은 2026-09 개찰분부터만 있고 채움 약 66%다. 품목 다시 읽기(#496)가 지난 달을 채우면 다음 빌드에 저절로 들어간다.
- [`domain-and-data.md`](../architecture/domain-and-data.md)의 mart 목록에 `firm_round_entry`를 더했다(#935).

## Rejected alternatives

- **core를 그때그때 읽는다.** 개정본 정리·단위 변환·낙찰 판정이 요청마다 반복되고, 가장 큰 업체 집계 하나가 이미 2.8초다.
- **업체×달, 업체×학교, 업체×품목 집계 mart를 따로 둔다.** 칸마다 표가 생기고 묶음·기간 조합마다 집계가 곱으로 늘어난다.
- **36달 또는 전체 기간(2015~)을 담는다.** 사본 크기가 1.5배 넘게 는다. 2년 창 밖 업체는 `firm_directory`의 머리와 마지막 투찰일로 보인다.
- **`history-marts` 회차 안에서 만든다.** 지금 장치는 회차마다 모든 과거 기록 mart를 만들어 하루 한 번만 고를 수 없고, 07:40 회차는
  밤 쓰임에 그날 낮 개찰이 빠진다.
- **하루 네 번 빌드한다.** 과거 기록 mart와 같은 mutex를 더 오래 잡고, 회차마다 사본이 보존 기간 동안 쌓인다. 쓰임(전날 밤)에 비해 얻는 신선도가 작다.
- **낙찰자를 `org_round_summary`에서 조인해 읽는다.** 빌드가 다른 두 mart를 섞어 낙찰자가 어긋난다.
- **`org_round_summary`에 업체 열을 더해 하나로 쓴다.** 그 표는 공고 한 줄이라 넣었지만 못 딴 공고를 담지 못한다.
- **이름 문자열로 업체를 찾고 묶는 검색 색인.** AGENTS 2를 어기고 동명 업체를 합친다.
