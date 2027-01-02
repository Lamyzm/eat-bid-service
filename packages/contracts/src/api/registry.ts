/** @module 책임: 모든 공개 HTTP operation을 OpenAPI와 architecture 검사용 registry로 집계한다. */
import { healthOperationRegistry } from "../operations/health";
import { auctionV1OperationRegistry } from "./v1/auctions/operations";
import { codeSchemeV1OperationRegistry } from "./v1/code-schemes/operations";
import { eligibilityAreaV1OperationRegistry } from "./v1/eligibility-areas/operations";
import { firmRecordV1OperationRegistry } from "./v1/firm-records/operations";
import { extensionV1OperationRegistry } from "./v1/extension/compatibility.operations";
import { intakeV1OperationRegistry } from "./v1/intake/status.operations";
import { intakeTodayV1OperationRegistry } from "./v1/intake/today.operations";
import { intakeOpeningsV1OperationRegistry } from "./v1/intake/openings.operations";
import { intakeRegionsV1OperationRegistry } from "./v1/intake/regions.operations";
import { intakeFeedV1OperationRegistry } from "./v1/intake/feed.operations";
import { myBidBoardV1OperationRegistry } from "./v1/me/bid-board.operations";
import { auctionLedgerV1OperationRegistry } from "./v1/me/auction-ledger.operations";
import { myAuctionLedgerV1OperationRegistry } from "./v1/me/auction-ledger-mine.operations";
import { myAuctionReplayValuesV1OperationRegistry } from "./v1/me/auction-replay-values.operations";
import { myOpeningDayV1OperationRegistry } from "./v1/me/opening-days.operations";
import { openingDayV1OperationRegistry } from "./v1/opening-days/operations";
import { myAuctionModelValuesV1OperationRegistry } from "./v1/me/auction-model-values.operations";
import { myResultPeriodsV1OperationRegistry } from "./v1/me/result-periods.operations";
import { myWinnerRankingV1OperationRegistry } from "./v1/me/winner-ranking.operations";
import { myValueMethodWinsV1OperationRegistry } from "./v1/me/value-method-wins.operations";
import { myNoticeValuesV1OperationRegistry } from "./v1/me/notice-values.operations";
import { myNoticeValueStatesV1OperationRegistry } from "./v1/me/notice-value-states.operations";
import { myRecentBidAreasV1OperationRegistry } from "./v1/me/recent-bid-areas.operations";
import { myEnteredAuctionsV1OperationRegistry } from "./v1/me/entered-auctions.operations";
import { myBidHistorySummaryV1OperationRegistry } from "./v1/me/bid-history-summary.operations";
import { myResultAuctionsV1OperationRegistry } from "./v1/me/result-auctions.operations";
import { myHomeV2OperationRegistry } from "./v2/me/home.operations";
import { myAreaAwardsV1OperationRegistry } from "./v1/me/area-awards.operations";
import { areaAnalysisV1OperationRegistry } from "./v1/me/area-analysis.operations";
import { myBusinessBidValueV1OperationRegistry } from "./v1/me/business-bid-value.operations";
import { myPanelNoticeV1OperationRegistry } from "./v1/me/panel-notice.operations";
import { myPanelTodayV1OperationRegistry } from "./v1/me/panel-today.operations";
import { myBusinessEatObservationV1OperationRegistry } from "./v1/me/business-eat-observation.operations";
import { myBidReviewV1OperationRegistry } from "./v1/me/bid-review.operations";
import { myFloorBidV1OperationRegistry } from "./v1/me/floor-bids.operations";
import { myBidObservationV1OperationRegistry } from "./v1/me/bid-observations.operations";
import { myFilterCombinationV1OperationRegistry } from "./v1/me/filter-combination.operations";
import { meV1OperationRegistry } from "./v1/me/operations";
import { myRegionPreferenceV1OperationRegistry } from "./v1/me/region-preference.operations";
import { myResultSeenCursorV1OperationRegistry } from "./v1/me/result-seen-cursor.operations";
import { analysisV1OperationRegistry } from "./v1/analysis/operations";
import { floorLineV1OperationRegistry } from "./v1/analysis/floor-lines.operations";
import { areaAwardPointsV1OperationRegistry } from "./v1/analysis/areas/award-points.operations";
import { nationalAwardPointsV1OperationRegistry } from "./v1/analysis/areas/national-award-points.operations";
import { areaMarketV1OperationRegistry } from "./v1/analysis/areas/area-market.operations";
import { myAreasV1OperationRegistry } from "./v1/me/areas/operations";
import { myAuctionV1OperationRegistry } from "./v1/me/auctions/operations";
import { myOrganizationV1OperationRegistry, organizationDetailV1OperationRegistry } from "./v1/organizations/operations";
import { auctionRostersV1OperationRegistry } from "./v1/auctions/list-auction-rosters.operations";
import { firmV1OperationRegistry } from "./v1/firms/operations";
import { searchV1OperationRegistry } from "./v1/search/operations";
import { myContactV1OperationRegistry } from "./v1/me/contact.operations";
import { myReadinessV1OperationRegistry } from "./v1/me/readiness.operations";
import { operatorContactSettingV1OperationRegistry } from "./v1/operator/contact-setting.operations";
import { operatorAccountPassV1OperationRegistry } from "./v1/operator/account-pass.operations";
import { operatorAccountSeatV1OperationRegistry } from "./v1/operator/account-seat.operations";
import { operatorCustomerV1OperationRegistry } from "./v1/operator/customer.operations";
import { operatorNoteV1OperationRegistry } from "./v1/operator/operator-note.operations";
import { operatorTaskV1OperationRegistry } from "./v1/operator/task.operations";
import { operatorSharedCustomerV1OperationRegistry } from "./v1/operator/shared-customer.operations";
import { operatorValueOrderV1OperationRegistry } from "./v1/operator/value-order.operations";
import { operatorFirmPhoneV1OperationRegistry } from "./v1/operator/firm-phone.operations";
import { operatorFirmSalesV1OperationRegistry } from "./v1/operator/firm-sales.operations";
import { operatorBusinessAreaV1OperationRegistry } from "./v1/operator/business-area.operations";
import { operatorBusinessSlotsV1OperationRegistry } from "./v1/operator/business-slots.operations";
import { operatorFirmV1OperationRegistry } from "./v1/operator/firm.operations";
import { operatorFirmLedgerV1OperationRegistry } from "./v1/operator/firm-ledger.operations";
import { operatorCallScriptV1OperationRegistry } from "./v1/operator/call-script.operations";
import { operatorFirmCallV1OperationRegistry } from "./v1/operator/firm-call.operations";
import { operatorFirmListV1OperationRegistry } from "./v1/operator/firm-list.operations";
import { operatorFirmRecordLinkV1OperationRegistry } from "./v1/operator/firm-record-link.operations";
import { operatorFirmValueComparisonV1OperationRegistry } from "./v1/operator/firm-value-comparison.operations";
import { operatorTrialAccountV1OperationRegistry } from "./v1/operator/trial-account.operations";
import { operatorLearnedFirmDesignationV1OperationRegistry } from "./v1/operator/learned-firm-designation.operations";
import { operatorMarketSeatV1OperationRegistry } from "./v1/operator/market-seat.operations";
import { operatorValueCheckV1OperationRegistry } from "./v1/operator/value-check.operations";
import { operatorCollectionMonitorV1OperationRegistry } from "./v1/operator/collection-monitor.operations";
import { sessionV1OperationRegistry } from "./v1/session/operations";
import { createOperationRegistry, type PublicHttpOperation } from "./operation";

// OpenAPI와 architecture 검사는 검토된 공개 operation registry 하나만 순회한다. 타입을 적지 않으면 operation마다의 타입을 모두 이어 붙이다가
// TypeScript가 선언 파일에 쓸 수 있는 길이를 넘는다(TS7056). 부르는 쪽의 정확한 타입은 resource마다의 operation이 갖는다.
export const publicHttpOperationRegistry: readonly PublicHttpOperation[] = createOperationRegistry([
  ...auctionV1OperationRegistry,
  // 공고 상세 펼침의 여러 공고 명단이다(#1245). `auctions/{auctionId}`와 길이 겹치지 않게 자원을 따로 둔다.
  ...auctionRostersV1OperationRegistry,
  ...codeSchemeV1OperationRegistry,
  ...eligibilityAreaV1OperationRegistry,
  // 상세 분석 조회다. 기관 점과 비교군을 한 응답으로 내며 유료 인가가 붙는다(EAT-216).
  ...analysisV1OperationRegistry,
  // 하한선 자리(PDR-0009)다. 같은 `analysis` resource의 시장 조회이며 로그인 게이트를 공유한다.
  ...floorLineV1OperationRegistry,
  // 공고·학교 상세 지난 공고 판의 참가제한지역 낙찰 점이다(#931). 같은 `analysis` resource의 공개 낙찰 사실이라 로그인만 묻는다.
  ...areaAwardPointsV1OperationRegistry,
  ...nationalAwardPointsV1OperationRegistry,
  // 심화 분석 전국·지역 상세의 공개 사실이다(#926). 같은 `analysis` resource의 지역 mart 숫자라 로그인만 묻는다.
  ...areaMarketV1OperationRegistry,
  // 학교(구매기관) 상세의 공개 사실 칸이다(#933). 공개 공고·명단에서 센 것이라 로그인만 묻고 고객 배정은 싣지 않는다.
  ...organizationDetailV1OperationRegistry,
  // 업체 상세·업체 찾기다(#936). 다른 업체의 이력이라 계정 이용권이 있을 때만 열고 고객 배정은 싣지 않는다(ADR 0099 결정 6).
  ...firmV1OperationRegistry,
  // 머리 찾기 칸이다(#938). 공개 지역 코드·구매기관·공고번호만 찾으므로 로그인만 묻는다.
  ...searchV1OperationRegistry,
  ...sessionV1OperationRegistry,
  // 브라우저 확장이 자기 버전을 서버의 최소 버전과 맞춰 본다(#488). 개인 응답이 아니고 로그인 없이 부르므로 `me`가 아니라 따로 둔다.
  ...extensionV1OperationRegistry,
  // 링크를 받은 사람이 로그인 없이 여는 투찰 기록이다(ADR 0163). 링크 값이 열쇠라 누구의 계정 상태도 아니다.
  ...firmRecordV1OperationRegistry,
  // 수집 표지다. 계정과 무관한 공개 사실이라 `me`가 아니라 자기 resource에 산다(ADR 0121 결정 4).
  ...intakeV1OperationRegistry,
  // 오늘 수집이다(#927). 같은 `intake` resource의 공개 수집 사실이라 로그인만 묻는다.
  ...intakeTodayV1OperationRegistry,
  // 전국 개찰 예정 수다(#1243). 같은 `intake` resource의 공개 사실이다.
  ...intakeOpeningsV1OperationRegistry,
  // 홈 전국 현황판의 지역별 건수와 새 공고·결과를 섞은 목록이다(#1182). 같은 `intake` resource의 공개 사실이다.
  ...intakeRegionsV1OperationRegistry,
  ...intakeFeedV1OperationRegistry,
  // 개찰 하루의 공유 사실이다(ADR 0134, #1293). 계정 값은 `me`의 `getMyOpeningDay`가 따로 낸다.
  ...openingDayV1OperationRegistry,
  ...meV1OperationRegistry,
  // 같은 `me` resource라 개인 응답 헤더 prefix는 계정 registry가 이미 만든다. 관심 지역도 개인 상태이며
  // 공개 registry에 함께 있어야 OpenAPI와 경계 검사가 이 두 operation을 본다.
  ...myRegionPreferenceV1OperationRegistry,
  // 홈의 '결과가 새로 나옴'을 가리는 '확인함' 커서다(ADR 0129 결정 2). workspace의 사람마다 남기는 개인 상태라 `me`에 산다.
  ...myResultSeenCursorV1OperationRegistry,
  // 같은 `me` resource라 private 응답 헤더 prefix는 이미 계정 registry가 만든다. OpenAPI와 경계
  // 검사가 이 operation을 보려면 공개 registry에도 함께 있어야 한다.
  ...myBidObservationV1OperationRegistry,
  // 저장된 조건 조합도 개인 상태라 같은 `me` resource에 산다. 건수 operation이 `:filterCombinationId`보다
  // 앞에 있어야 `counts`가 id로 먹히지 않는다 — registry 순서와 Nest handler 순서가 같아야 한다.
  ...myFilterCombinationV1OperationRegistry,
  // 오늘 투찰 한 장은 워크스페이스의 관심 지역과 등록 사업자 시장으로 정해지는 개인 응답이라 같은 `me` resource에 산다.
  ...myBidBoardV1OperationRegistry,
  ...myBidReviewV1OperationRegistry,
  // 확장 사이드 패널이 등록 사업장 하나·eaT 공고 하나의 값을 묻는다(ADR 0078, #270). 오늘 투찰과 같은 값이라 같은 `me` resource다.
  ...myBusinessBidValueV1OperationRegistry,
  // 같은 패널이 보는 공고의 지난 낙찰과 개찰 결과다. 값 조회를 넓히면 옛 확장의 strict 검증이 깨져 따로 둔다(#1389).
  ...myPanelNoticeV1OperationRegistry,
  ...myPanelTodayV1OperationRegistry,
  // 확장이 사용자 eaT 세션에서 읽은 판정·넣은 금액을 그 사업장의 관측으로 남긴다(ADR 0078 결정 7, #272).
  ...myBusinessEatObservationV1OperationRegistry,
  // 결과·성적·공고 상세·학교·확장이 같은 공고를 같은 값으로 세는 공고 장부다(#307). 내 사업장 범위의 개인 응답이라 `me`에 산다.
  ...auctionLedgerV1OperationRegistry,
  // 결과 화면의 계정 단위 장부와 내 지역 다른 공고다(#924). 같은 장부 규칙을 쓰는 개인 응답이라 `me`에 산다.
  ...myAuctionLedgerV1OperationRegistry,
  // 결과 화면 기간 단추의 달·해·전체 기간 집계다(#1174). 장부와 같은 줄 규칙을 쓰는 개인 응답이라 `me`에 산다.
  ...myResultPeriodsV1OperationRegistry,
  ...myWinnerRankingV1OperationRegistry,
  ...myValueMethodWinsV1OperationRegistry,
  // 넣을 공고 펼침판의 보이는 쪽 값, 최근 넣은 지역(#1246), 개찰 전 넣은 공고(#1334)다. 목록은 공개 사실(`listOpenAuctions`)이고 이 셋은 계정 응답이다.
  ...myNoticeValuesV1OperationRegistry,
  // 홈의 `오늘 넣을 공고`가 값이 있는 공고를 셀 때 쓴다. 값을 싣지 않아 화면 장부에 남지 않는다(#1546).
  ...myNoticeValueStatesV1OperationRegistry,
  ...myRecentBidAreasV1OperationRegistry,
  ...myEnteredAuctionsV1OperationRegistry,
  // 새 넣을 공고가 처음 목록을 거르는 재료인 지난 1년 넣은 공고의 지역·품목 수다(#1325). 계정 사업장으로 정해지는 개인 응답이라 `me`에 산다.
  ...myBidHistorySummaryV1OperationRegistry,
  ...myResultAuctionsV1OperationRegistry,
  // 홈 한 화면의 계정 사실을 한 번에 낸다(ADR 0129 결정 1, #1178). 내 사업장 범위의 개인 응답이라 `me`에 산다.
  ...myHomeV2OperationRegistry,
  ...myAreaAwardsV1OperationRegistry,
  // 심화 분석 내 지역 목록·지역 하나의 내 성적이다(#926). 계정 사업장으로 정해지는 개인 응답이라 `me`에 산다.
  ...myAreasV1OperationRegistry,
  // 공고 상세의 사업장마다 값 칸·결과다(#931). 넣을 공고와 장부의 판정을 공고 하나에 쓰는 개인 응답이라 `me`에 산다.
  ...myAuctionV1OperationRegistry,
  // 공고 상세 명단의 eatbid 줄이 읽는 기준 사업장의 공고별 재생 값이다(ADR 0129 결정 3, #1175). 계정마다 다른 값이라 공유 명단 캐시가 아니라 `me`에 산다.
  ...myAuctionReplayValuesV1OperationRegistry,
  // 개찰 하루 그림에 겹칠 내 사업장의 넣은 값·결과·다시 계산한 값이다(ADR 0134, #1293). 계정 값이라 `me`에 산다.
  ...myOpeningDayV1OperationRegistry,
  // 공고 상세의 `eatbid 추천 ▾` 겹쳐 보기와 고른 사업장마다의 eatbid 줄이 읽는 방식별 지난 값이다(PDR-0036 결정 8·10, #1197). 계정 값이라 `me`에 산다.
  ...myAuctionModelValuesV1OperationRegistry,
  // 학교 상세의 내 성적이다(#933). 기관 장부를 사업장마다 센 개인 응답이라 `me`에 산다.
  ...myOrganizationV1OperationRegistry,
  // 심화 분석은 참가제한지역 하나의 공고를 내 사업장 기준 장부 줄로 싣는다(#313). 장부와 같은 줄 규칙이라 같은 `me` resource다.
  ...areaAnalysisV1OperationRegistry,
  // 하한선 자리에 겹칠 내 사업자 투찰이다(PDR-0009). 등록 사업자로 범위가 정해지는 개인 응답이라 `me`에 산다.
  ...myFloorBidV1OperationRegistry,
  // 고객 화면·확장이 연락처·입금 계좌 줄에 그릴 운영자 연락처와 내 계정 전화번호다(ADR 0089 결정 7, #401).
  ...myContactV1OperationRegistry,
  // 처음 온 고객의 `내 계정` 준비 순서가 읽는 사업장별 첫 eaT 관측과 이용권 기간 판정이다(ADR 0096 결정 1, #688).
  ...myReadinessV1OperationRegistry,
  // 운영자 전용이다. 자리 목록·명령은 사장님 응답과 섞이지 않게 resource를 따로 둔다(ADR 0071 결정 9).
  ...operatorMarketSeatV1OperationRegistry,
  // 운영자가 업체 하나를 골라 둘러보는 검색·최근 본 업체다(#251). 같은 `operator` resource라 손님 응답과 섞이지 않는다.
  ...operatorFirmV1OperationRegistry,
  // 운영자가 고른 업체 하나의 성적 장부다(#403). 고객이 아닌 업체도 보므로 `me`가 아니라 `operator`에 산다.
  ...operatorFirmLedgerV1OperationRegistry,
  // 고객에게 보일 운영자 전화번호·입금 계좌 설정이다(ADR 0089 결정 7, #401). 쓰기는 운영자만 한다.
  ...operatorContactSettingV1OperationRegistry,
  // 운영자가 계정의 학습 업체를 정한다(ADR 0089 결정 4).
  ...operatorLearnedFirmDesignationV1OperationRegistry,
  // 운영자가 계정의 학습 업체와 같은 사업자번호의 연결 계정을 정한다(ADR 0089 결정 3·4).
  // 운영자가 계정 이용권을 발급·연장·취소·해지한다. 값을 받는 조건은 이 이용권 하나다(ADR 0089 결정 1·2).
  ...operatorAccountPassV1OperationRegistry,
  // 운영자가 고객(계정)을 찾고 한 명을 열어 이름을 붙인다(admin-area §6·§7, #384).
  ...operatorCustomerV1OperationRegistry,
  // 운영자가 고객·업체에 남기는 연락 기록과 다시 연락할 날이다(ADR 0094 결정 2·3, #695).
  ...operatorNoteV1OperationRegistry,
  ...operatorTaskV1OperationRegistry,
  // 같은 공고에 함께 넣은 고객과 그 공고 목록이다(ADR 0094 결정 5, #707).
  ...operatorSharedCustomerV1OperationRegistry,
  ...operatorValueOrderV1OperationRegistry,
  // 업체 한 곳 운영 판(우리 고객·영업 안 함·운영자가 적은 전화번호)이다(ADR 0094 결정 2·3, #712).
  ...operatorFirmPhoneV1OperationRegistry,
  // 업체마다 만들고 끄는 투찰 기록 링크다(ADR 0163).
  ...operatorFirmRecordLinkV1OperationRegistry,
  ...operatorFirmSalesV1OperationRegistry,
  // 전국 업체를 12달 합계 한 줄씩으로 견주는 목록과 목록을 나누는 기준이다(ADR 0157).
  ...operatorFirmListV1OperationRegistry,
  ...operatorFirmValueComparisonV1OperationRegistry,
  // 운영자가 업체와의 통화를 기록하는 목록, 맡기, 통화, 통화하면서 보는 글이다(ADR 0158).
  ...operatorFirmCallV1OperationRegistry,
  ...operatorCallScriptV1OperationRegistry,
  // 운영자가 투찰 기록 없는 사업장의 넣을 공고 지역을 정하고, 지역 모르는 사업장을 할 일로 본다(#482).
  ...operatorBusinessAreaV1OperationRegistry,
  // 계정의 사업장 칸 수다. 넘어도 막지 않고 운영자가 본다(ADR 0146).
  ...operatorBusinessSlotsV1OperationRegistry,
  ...operatorTrialAccountV1OperationRegistry,
  // 계정이 든 지역과 품목 자리다. 다른 계정이 있어도 막지 않고 운영자에게 보여 준다(ADR 0152).
  ...operatorAccountSeatV1OperationRegistry,
  // 영업 상담 중인 업체를 한 곳씩 넣어 재생 성적을 보는 확인 대상이다(ADR 0090 결정 8).
  ...operatorValueCheckV1OperationRegistry,
  // 운영자 수집 관제다. 기준 표·회차·위반 원장을 판정 없이 그대로 읽는다(ADR 0092 결정 5, #574).
  ...operatorCollectionMonitorV1OperationRegistry,
  ...healthOperationRegistry,
] as const);
