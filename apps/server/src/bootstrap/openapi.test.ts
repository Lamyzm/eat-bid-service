import { describe, expect, test } from "bun:test";
import {
  auctionV1Operations,
  publicHttpOperationRegistry,
} from "@eatbid/contracts";

function openApiStringSchemaAccepts(
  schema: { type?: string; minLength?: number; maxLength?: number; pattern?: string },
  value: string,
): boolean {
  return schema.type === "string"
    && (schema.minLength === undefined || value.length >= schema.minLength)
    && (schema.maxLength === undefined || value.length <= schema.maxLength)
    && (schema.pattern === undefined || new RegExp(schema.pattern, "u").test(value));
}

describe("canonical OpenAPI 산출물", () => {
  test("고유하고 안정적인 operation과 전체 route를 가진 결정적 OpenAPI 3.0.3을 만든다", async () => {
    const module = await import("./openapi").catch(() => undefined);
    expect(module, "OpenAPI boundary must exist").toBeDefined();
    const first = module!.serializeOpenApi(module!.createOpenApiDocument());
    const second = module!.serializeOpenApi(module!.createOpenApiDocument());
    expect(first).toBe(second);
    const document = JSON.parse(first) as any;
    expect(document.openapi).toBe("3.0.3");
    expect(Object.keys(document.paths).sort()).toEqual([
      // 심화 분석 전국 탭이다(#926). 시도마다 도형 키와 시군구 지역 숫자를 한 응답으로 싣는다.
      "/api/v1/analysis/areas",
      // 공고 상세 `이 지역 낙찰 점`이다(#931). 조건 칸마다 켜고 끈 건수를 같은 build에서 센다.
      "/api/v1/analysis/areas/{eligibilityAreaId}/award-points",
      // 지역 상세의 공개 사실 넷이다(#926). 같은 기간·조건으로 요약·분포·학교·낙찰 업체를 따로 받는다.
      "/api/v1/analysis/areas/{eligibilityAreaId}/distribution",
      "/api/v1/analysis/areas/{eligibilityAreaId}/organizations",
      "/api/v1/analysis/areas/{eligibilityAreaId}/summary",
      "/api/v1/analysis/areas/{eligibilityAreaId}/winners",
      "/api/v1/analysis/award-points",
      "/api/v1/analysis/distribution",
      // 하한선 자리(PDR-0009)다. 지역 목록을 고정 경로로 먼저 두어 같은 prefix의 조회와 겹치지 않게 한다.
      "/api/v1/analysis/floor-lines",
      "/api/v1/analysis/floor-lines/regions",
      "/api/v1/analysis/history",
      // 분석 조건 막대의 판 셋(품목·기관·지역)이다(#1011). 판 하나를 열 때 그 판의 건수만 묻는다.
      "/api/v1/analysis/item-options",
      "/api/v1/analysis/monthly",
      "/api/v1/analysis/organization-options",
      "/api/v1/analysis/region-options",
      "/api/v1/analysis/time-series",
      // 공고 상세 펼침의 여러 공고 명단이다(#1245). `auctions/{auctionId}`와 길이 겹치지 않게 자원을 따로 둔다.
      "/api/v1/auction-rosters",
      "/api/v1/auctions",
      "/api/v1/auctions/summary",
      "/api/v1/auctions/{auctionId}",
      // 운영자만 보는 추천 투찰가다(ADR 0062). 공고 응답과 권한 수준이 달라 path를 나눴다.
      "/api/v1/auctions/{auctionId}/bid-position",
      "/api/v1/auctions/{auctionId}/item-cells",
      "/api/v1/auctions/{auctionId}/roster",
      // listCodes는 EAT-57이 계약을 소유하고 Nest handler는 아직 없다. registry가 OpenAPI의 단일
      // 출처이므로 계약이 열린 사실이 여기 그대로 드러나야 하고, 구현이 붙는 변경에서 handler와
      // e2e가 같이 온다.
      "/api/v1/code-schemes/{scheme}/codes",
      // 참가제한지역 선택 목록과 저장 전 미리보기다. `listCodes`가 활성 release 없는 체계를 404로 답하고
      // 라벨을 필수로 요구해 이 축을 실을 수 없어서 별도 resource로 열렸다(ADR 0048 결정 8).
      "/api/v1/eligibility-areas",
      "/api/v1/eligibility-areas/coverage",
      // 브라우저 확장이 자기 버전을 서버의 최소 버전과 맞춰 본다(#488). 로그인 없이 부르는 판정이라 `me` 밖이다.
      "/api/v1/extension/compatibility",
      // 링크를 받은 사람이 로그인 없이 여는 업체 한 곳의 투찰 기록이다(ADR 0163).
      "/api/v1/firm-records/{token}",
      // 업체 찾기·업체 상세다(#936). 이용권 있는 계정만 열고 검색은 하루 횟수 한도가 있다.
      "/api/v1/firms",
      "/api/v1/firms/{supplierPartyId}",
      "/api/v1/firms/{supplierPartyId}/bids",
      // 홈 전국 현황판의 시간순 목록이다(#1182). 새 공고와 결과를 섞은 차례와 묶음을 서버가 정한다.
      "/api/v1/intake/feed",
      // 홈 `오늘 전국 개찰`의 개찰 예정 수다(#1243). 오늘 나온 결과가 아니라 오늘 개찰할 공고를 센다.
      "/api/v1/intake/openings",
      // 홈 전국 현황판의 시도 지도·시군구 타일 건수다(#1182).
      "/api/v1/intake/regions",
      // 화면 머리가 30초마다 읽는 수집 표지다. 계정과 무관한 사실이라 `me` 밖의 자기 resource다(ADR 0121).
      "/api/v1/intake/status",
      // 오늘 수집이다(#927). 회차 띠·시도별 건수·회차 묶음 줄을 한 응답으로 싣는다.
      "/api/v1/intake/today",
      // 결과 화면의 내 지역 다른 공고(#809)와 계정 단위 장부다(#924). 사업장별 장부와 같은 줄 규칙을 업체 여럿에 편다.
      "/api/v1/me/area-awards",
      // 심화 분석 내 지역 목록과 지역 하나의 내 성적이다(#926). 계정 사업장으로 정해지는 개인 응답이다.
      "/api/v1/me/areas/overview",
      "/api/v1/me/areas/{eligibilityAreaId}/record",
      "/api/v1/me/auction-ledger",
      // 공고 상세 명단의 eatbid 줄이 읽는 기준 사업장의 공고별 재생 값이다(#1175).
      "/api/v1/me/auction-model-values",
      "/api/v1/me/auction-replay-values",
      // 공고 상세 오른쪽 칸이다(#931). 열린 공고는 사업장별 값 칸, 개찰된 공고는 사업장별 결과다.
      "/api/v1/me/auctions/{auctionId}/bid-values",
      "/api/v1/me/auctions/{auctionId}/outcome",
      // 한 path에 조회와 등록 두 method가 함께 있다. path item을 덮어쓰면 하나가 문서에서 사라진다.
      // 운영자만 보는 오늘 투찰 한 장이다(PDR-0008). 관심 지역과 등록 사업자 시장으로 정해지는 개인 응답이라 `me` 아래다.
      "/api/v1/me/bid-board",
      // 넣을 공고 조건 판의 칸 수와 build 사이 새 줄이다(#919). 목록 응답에 넣으면 쪽마다 같은 집계를 다시 한다.
      "/api/v1/me/bid-board/arrivals",
      "/api/v1/me/bid-board/facets",
      // 새 넣을 공고가 처음 목록을 거르는 재료인 지난 1년 넣은 공고의 지역·품목 수다(#1325).
      "/api/v1/me/bid-history-summary",
      "/api/v1/me/bid-review",
      "/api/v1/me/businesses",
      "/api/v1/me/businesses/{businessId}",
      // 심화 분석은 참가제한지역 하나의 공고를 이 사업장 기준 장부 줄로 싣는다(#313).
      "/api/v1/me/businesses/{businessId}/area-analysis",
      // 결과·성적·학교가 같은 공고를 같은 값으로 세는 공고 장부다(#307). 기관별 장부와 같은 줄 규칙이다.
      "/api/v1/me/businesses/{businessId}/auction-ledger",
      "/api/v1/me/businesses/{businessId}/bid-observations",
      // 확장 사이드 패널이 등록 사업장 하나·eaT 공고 하나의 값을 묻는다(#270). 공고번호는 query다.
      "/api/v1/me/businesses/{businessId}/bid-value",
      // 확장이 사용자 eaT 세션에서 읽은 판정·넣은 금액을 그 사업장의 관측으로 남긴다(#272).
      "/api/v1/me/businesses/{businessId}/eat-observations",
      "/api/v1/me/businesses/{businessId}/location",
      "/api/v1/me/businesses/{businessId}/panel-notice",
      // 내 계정 전화번호다(#401). 조회와 통째 교체 두 method가 한 path에 있고 null이면 지운다.
      "/api/v1/me/contact-phone",
      // 넣을 공고 목록의 `넣음` 표시가 읽는 개찰 전 넣은 공고다(#1334).
      "/api/v1/me/entered-auctions",
      "/api/v1/me/filter-combinations",
      "/api/v1/me/filter-combinations/counts",
      "/api/v1/me/filter-combinations/{filterCombinationId}",
      // 하한선 자리에 겹칠 내 사업자 투찰이다(PDR-0009). 등록 사업자로 범위가 정해져 me에 산다.
      "/api/v1/me/floor-bids",
      // 하한선 자리의 기본 지역이다. 내 사업자 투찰로 세어 me에 산다(EAT-360).
      "/api/v1/me/floor-region",
      // 홈 한 화면의 계정 사실을 한 번에 낸다(ADR 0129 결정 1).
      "/api/v1/me/initialization",
      // 홈의 `오늘 넣을 공고`가 값이 있는 공고를 셀 때 쓴다. 값을 싣지 않는다(#1546).
      "/api/v1/me/notice-value-states",
      // 넣을 공고 보이는 쪽(최대 100건)의 값이다. 목록(공개 사실)과 나눈다(#1246).
      "/api/v1/me/notice-values",
      "/api/v1/me/opening-days",
      "/api/v1/me/opening-days/{day}",
      // 고객 화면·확장이 연락처·입금 계좌 줄에 그릴 운영자 연락처다(#401).
      "/api/v1/me/operator-contact",
      "/api/v1/me/organizations/{organizationId}/auction-ledger",
      "/api/v1/me/organizations/{organizationId}/bids",
      // 학교 상세의 내 성적이다(#933). 기관 장부를 사업장마다 센다.
      "/api/v1/me/organizations/{organizationId}/record",
      // 확장 패널이 공고를 열지 않은 화면에 보이는 오늘 넣을 공고다(#1556).
      "/api/v1/me/panel-today",
      "/api/v1/me/readiness",
      // 넣을 공고 `최근 넣은` 칩·`참가 제한 지역` 칸의 지역별 넣은 공고 수다(#1246).
      "/api/v1/me/recent-bid-areas",
      // 조회와 통째 교체 두 method가 한 path에 있다. 부분 갱신 command는 만들지 않는다.
      "/api/v1/me/region-preference",
      // 결과 화면의 공고 단위 목록이다(#1244). 계정 장부는 한 줄이 공고 × 사업장이라 공고 단위 거름·건수를 따로 낸다.
      "/api/v1/me/result-auctions",
      "/api/v1/me/result-periods",
      // 홈의 '결과가 새로 나옴'을 가리는 '확인함' 커서를 앞으로 옮기는 command다(ADR 0129 결정 2).
      "/api/v1/me/result-seen-cursor",
      // 값 방식(그 달 선정·K2·B0·V6)마다 견준 공고·낙찰·놓친 공고 중 낙찰을 센다(#1241). 홈·결과 펼침이 쓴다.
      "/api/v1/me/value-method-wins",
      // 내가 넣은 공고의 낙찰 업체 순위다(#1242). 홈 `낙찰 1위 업체`와 결과 `가장 많이 낙찰받은 업체`가 함께 쓴다.
      "/api/v1/me/winner-ranking",
      "/api/v1/opening-days",
      "/api/v1/opening-days/{day}",
      // 운영자 계정 이용권이다(ADR 0089 결정 2). 일괄 연장은 계정 경로와 겹치지 않게 resource 이름을 따로 두었다.
      "/api/v1/operator/account-pass-extensions",
      "/api/v1/operator/account-passes/{workspaceId}",
      "/api/v1/operator/account-passes/{workspaceId}/cancellation",
      "/api/v1/operator/account-passes/{workspaceId}/extension",
      "/api/v1/operator/account-passes/{workspaceId}/termination",
      // 지역을 모르는 사업장 목록이다(#482). 고객 하나에 묶이지 않는 운영자 할 일이라 고객 경로 밖에 둔다.
      "/api/v1/operator/business-areas/unset",
      // 운영자가 업체와의 통화를 기록하는 목록, 맡기, 통화, 통화 글이다(ADR 0158).
      "/api/v1/operator/call-list",
      "/api/v1/operator/call-list/firms/{supplierPartyId}",
      "/api/v1/operator/call-list/order",
      "/api/v1/operator/call-script",
      "/api/v1/operator/calls/{callId}/leave",
      "/api/v1/operator/calls/{callId}/result",
      // 운영자 수집 관제(#574)다. 기준·실행·경보 원장을 판정 없이 읽는 보드와 모드 하나다.
      "/api/v1/operator/collection-sources",
      "/api/v1/operator/collection-sources/{collectionSourceId}",
      // 운영자 고객 목록·고객 한 명·운영자가 붙이는 고객 이름이다(#384). 이름은 고객 아래 통째 교체 segment다.
      "/api/v1/operator/contact-setting",
      // 고객 목록 줄의 기록 조각이다(#695). 목록 응답에 칸을 더하지 않으려고 따로 두고, customers/{workspaceId}와 겹치지 않게 이름을 나눴다.
      "/api/v1/operator/customer-note-matches",
      "/api/v1/operator/customers",
      "/api/v1/operator/customers/{workspaceId}",
      "/api/v1/operator/customers/{workspaceId}/business-areas",
      // 계정의 사업장 칸 수다(#1445).
      "/api/v1/operator/customers/{workspaceId}/business-slots",
      "/api/v1/operator/customers/{workspaceId}/businesses",
      "/api/v1/operator/customers/{workspaceId}/businesses/{businessId}",
      // 운영자가 정한 사업장 지역의 통째 교체다(#482).
      "/api/v1/operator/customers/{workspaceId}/businesses/{businessId}/eligibility-areas",
      // 사업장 하나와 함께 넣은 고객 한 곳이 같이 넣은 공고 목록이다(#707).
      "/api/v1/operator/customers/{workspaceId}/businesses/{businessId}/shared-attempts",
      // 계정 쪽 변경 기록과 새 고객에서 빼기다(#689).
      "/api/v1/operator/customers/{workspaceId}/changes",
      // 운영자가 고객에게 연락할 번호 하나다(#682). 고객 한 건 응답에 key를 더하면 옛 web이 strict 검증에서 깨져 따로 둔다.
      "/api/v1/operator/customers/{workspaceId}/contact-phone",
      "/api/v1/operator/customers/{workspaceId}/name",
      "/api/v1/operator/customers/{workspaceId}/new-customer-dismissal",
      // 운영자가 고객·업체에 남기는 연락 기록이다(#695). 숨기기는 기록 아래 동사 이름 segment다.
      "/api/v1/operator/customers/{workspaceId}/notes",
      "/api/v1/operator/customers/{workspaceId}/seats",
      "/api/v1/operator/customers/{workspaceId}/seats/{accountSeatId}",
      // 고객 화면 사업장마다 같은 공고에 함께 넣은 우리 고객이다(#707). 할 일 요약은 tasks의 opt-in include다.
      "/api/v1/operator/customers/{workspaceId}/shared-customers",
      // 운영자 시장 자리다(ADR 0071 결정 9). 자리 교체 뒤에도 운영자 전용이라 사장님 응답과 resource를 나눴다.
      // 연장·회수는 상태 변경 명령이라 자리 아래 동사 이름 segment다.
      // 전국 업체를 한 줄씩 견주는 목록과 목록을 나누는 기준이다(ADR 0157). 업체 검색이 `operator/firms`를 쓰고 있어 따로 둔다.
      "/api/v1/operator/firm-list",
      "/api/v1/operator/firm-list/rule",
      // 업체 찾기에서 전화번호가 있는 업체를 표시하고 거른다. 번호는 싣지 않는다(#1735).
      "/api/v1/operator/firm-phone-holders",
      "/api/v1/operator/firm-value-comparisons",
      // 운영자가 업체를 찾아 둘러보는 검색과 운영자 계정마다 남는 최근 본 업체다(#251).
      // 고객에게 보일 운영자 전화번호·입금 계좌 설정이다(#401). 조회와 통째 교체가 한 path다.
      "/api/v1/operator/firms",
      // 업체 한 곳 운영 판과 그 `영업 안 함`·전화번호, 업체와 함께 넣은 고객이다(#712).
      "/api/v1/operator/firms/{supplierPartyId}",
      "/api/v1/operator/firms/{supplierPartyId}/auction-ledger",
      "/api/v1/operator/firms/{supplierPartyId}/call-sheet",
      "/api/v1/operator/firms/{supplierPartyId}/calls",
      "/api/v1/operator/firms/{supplierPartyId}/chosen-phone",
      "/api/v1/operator/firms/{supplierPartyId}/decline",
      "/api/v1/operator/firms/{supplierPartyId}/holder",
      "/api/v1/operator/firms/{supplierPartyId}/notes",
      "/api/v1/operator/firms/{supplierPartyId}/phone",
      "/api/v1/operator/firms/{supplierPartyId}/phones",
      "/api/v1/operator/firms/{supplierPartyId}/phones/{source}",
      // 업체의 투찰 기록 링크를 만들고 끄는 운영자 조작이다(ADR 0163).
      "/api/v1/operator/firms/{supplierPartyId}/record-link",
      "/api/v1/operator/firms/{supplierPartyId}/shared-attempts",
      "/api/v1/operator/firms/{supplierPartyId}/shared-customers",
      "/api/v1/operator/firms/{supplierPartyId}/value-comparison",
      "/api/v1/operator/learned-firm-designations",
      "/api/v1/operator/market-seats",
      "/api/v1/operator/market-seats/{marketSeatId}/extension",
      "/api/v1/operator/market-seats/{marketSeatId}/revocation",
      "/api/v1/operator/notes/{noteId}/retraction",
      "/api/v1/operator/recent-firms",
      "/api/v1/operator/recent-firms/{supplierPartyId}",
      "/api/v1/operator/seats",
      // 운영 할 일 다섯 종류다(#701). 저장하지 않고 읽을 때 사실에서 만든다.
      "/api/v1/operator/tasks",
      "/api/v1/operator/trial-account",
      // 영업 상담 중인 업체를 넣는 확인 대상이다(ADR 0090 결정 8). 넣기는 목록 path의 POST, 빼기는 줄 아래 동사 이름 segment다.
      "/api/v1/operator/value-check-targets",
      "/api/v1/operator/value-check-targets/{valueCheckTargetId}/removal",
      // 확인 대상의 다시 계산한 성적이다(#444). 운영자 업체 판이 읽는다.
      "/api/v1/operator/value-check-targets/{valueCheckTargetId}/score",
      // 추천 값이 어느 사업장에 몇 번째로 나갔는지 읽는다(#1395). 순서를 바꾸는 operation은 없다.
      "/api/v1/operator/value-orders",
      "/api/v1/operator/value-orders/notices",
      "/api/v1/operator/workspaces",
      // 학교(구매기관) 상세의 공개 사실 칸이다(#933). 머리·요약, 지난 낙찰 점(조건 칸 ifToggled), 자주 넣는 업체다.
      "/api/v1/organizations/{organizationId}",
      "/api/v1/organizations/{organizationId}/award-points",
      "/api/v1/organizations/{organizationId}/bidders",
      "/api/v1/organizations/{organizationId}/round-history",
      // 공고 상세 `이 학교 지난 낙찰`의 학교 회차와 최근 회차 명단 점이다(#1245).
      "/api/v1/organizations/{organizationId}/rounds",
      // 모든 화면 위 머리 찾기 칸이다(#938). 지역·학교·공고번호를 묶음마다 다섯 줄까지 낸다.
      "/api/v1/search",
      "/api/v1/session",
      "/api/v2/me/home",
      "/health/live",
      "/health/ready",
    ]);
    const operations = Object.values(document.paths).flatMap((path: any) => Object.values(path)) as any[];
    const operationIds = operations.map((operation) => operation.operationId);
    expect(new Set(operationIds).size).toBe(operationIds.length);
    expect(operationIds.sort())
      .toEqual([
        "addOperatorAccountSeats",
        "addOperatorCallListFirm",
        "addOperatorCustomerNote",
        "addOperatorFirmNote",
        "addOperatorTrialBusiness",
        "addValueCheckTarget",
        "bulkExtendAccountPasses",
        "cancelAccountPass",
        "chooseOperatorFirmPhone",
        "clearMyBusinessLocation",
        "clearOperatorFirmPhone",
        "countMyFilterCombinations",
        "deleteMyFilterCombination",
        "designateLearnedFirm",
        "dismissOperatorNewCustomer",
        "extendAccountPass",
        "extendMarketSeat",
        "findAnalysisDistribution",
        "findAnalysisHistory",
        "findAnalysisItemOptions",
        "findAnalysisMonthly",
        "findAnalysisOrganizationOptions",
        "findAnalysisRegionOptions",
        "findAnalysisTimeSeries",
        "findAuction",
        "findFloorLineRegions",
        "findFloorLines",
        "findMyBidObservations",
        "findMyFloorBids",
        "findMyFloorRegion",
        "getAreaDistribution",
        "getAreaSummary",
        "getAuctionBidPosition",
        "getAuctionItemCells",
        "getAuctionRoster",
        "getBusinessAreaAnalysis",
        "getBusinessAuctionLedger",
        "getCollectionBoard",
        "getCollectionSourceDetail",
        "getCurrentSession",
        "getExtensionCompatibility",
        "getFirmProfile",
        "getFirmRecord",
        "getIntakeOpenings",
        "getIntakeRegionCounts",
        "getIntakeStatus",
        "getMyAreaRecord",
        "getMyAreasOverview",
        "getMyAuctionBidValues",
        "getMyAuctionLedger",
        "getMyAuctionModelValues",
        "getMyAuctionOutcome",
        "getMyAuctionReplayValues",
        "getMyBidBoard",
        "getMyBidBoardFacets",
        "getMyBidReview",
        "getMyBusinessBidValue",
        "getMyContactPhone",
        "getMyHome",
        "getMyNoticeValues",
        "getMyOpeningDay",
        "getMyOperatorContact",
        "getMyOrganizationRecord",
        "getMyPanelNotice",
        "getMyReadiness",
        "getMyRegionPreference",
        "getMyResultPeriods",
        "getMyValueMethodWins",
        "getMyWinnerRanking",
        "getNationalAreas",
        "getOpeningDay",
        "getOperatorAccountPass",
        "getOperatorAccountSeats",
        "getOperatorBusinessAreas",
        "getOperatorBusinessSlots",
        "getOperatorCallList",
        "getOperatorCallScript",
        "getOperatorCallSheet",
        "getOperatorContactSetting",
        "getOperatorCustomer",
        "getOperatorCustomerContactPhone",
        "getOperatorFirm",
        "getOperatorFirmLedger",
        "getOperatorFirmList",
        "getOperatorFirmPhones",
        "getOperatorFirmRecordLink",
        "getOperatorFirmValueComparison",
        "getOperatorFirmValueComparisons",
        "getOperatorTrialAccount",
        "getOperatorValueOrderBoard",
        "getOrganizationAuctionLedger",
        "getOrganizationProfile",
        "getValueCheckScore",
        "grantAccountPass",
        "grantMarketSeat",
        "healthLive",
        "healthReady",
        "holdOperatorFirm",
        "initializeCurrentAccount",
        "issueOperatorFirmRecordLink",
        "leaveOperatorCall",
        "listAreaAwardPoints",
        "listAreaOrganizations",
        "listAreaWinners",
        "listAuctionRosters",
        "listCodes",
        "listEligibilityAreas",
        "listFirmBids",
        "listIntakeFeed",
        "listMyAreaAwards",
        "listMyBidBoardArrivals",
        "listMyBusinesses",
        "listMyEnteredAuctions",
        "listMyFilterCombinations",
        "listMyNoticeValueStates",
        "listMyOpeningDays",
        "listMyOrganizationBids",
        "listMyPanelTodayNotices",
        "listMyRecentBidAreas",
        "listMyResultAuctions",
        "listNationalAwardPoints",
        "listOpenAuctions",
        "listOpeningDays",
        "listOperatorCustomerChanges",
        "listOperatorCustomerNoteMatches",
        "listOperatorCustomerNotes",
        "listOperatorCustomerSharedCustomers",
        "listOperatorCustomers",
        "listOperatorFirmNotes",
        "listOperatorFirmPhoneHolders",
        "listOperatorFirmSharedAttempts",
        "listOperatorFirmSharedCustomers",
        "listOperatorMarketSeats",
        "listOperatorRecentFirms",
        "listOperatorSeats",
        "listOperatorSharedAttempts",
        "listOperatorTasks",
        "listOperatorUnsetBusinesses",
        "listOperatorValueOrderNotices",
        "listOperatorWorkspaces",
        "listOrganizationAwardPoints",
        "listOrganizationBidders",
        "listOrganizationRoundHistory",
        "listOrganizationRounds",
        "listTodayIntake",
        "listValueCheckTargets",
        "markMyResultsSeen",
        "previewRegionCoverage",
        "putMyContactPhone",
        "putMyRegionPreference",
        "putOperatorContactSetting",
        "recordMyBusinessEatObservation",
        "recordOperatorCallResult",
        "recordOperatorRecentFirm",
        "registerMyBusiness",
        "removeOperatorAccountSeat",
        "removeOperatorCallListFirm",
        "removeOperatorFirmPhone",
        "removeValueCheckTarget",
        "renameOperatorCustomer",
        "retractOperatorNote",
        "revokeMarketSeat",
        "revokeMyBusiness",
        "revokeOperatorCustomerBusiness",
        "revokeOperatorFirmRecordLink",
        "saveMyFilterCombination",
        "saveOperatorFirmPhone",
        "search",
        "searchFirms",
        "searchOperatorFirms",
        "setMyBusinessLocation",
        "setOperatorBusinessAreas",
        "setOperatorBusinessSlots",
        "setOperatorCallListOrder",
        "setOperatorCallScript",
        "setOperatorFirmDecline",
        "setOperatorFirmListRule",
        "setOperatorFirmPhone",
        "startOperatorCall",
        "summarizeMyBidHistory",
        "summarizeOpenAuctions",
        "terminateAccountPass",
      ]);
    // 성공 status를 200으로 고정하지 않는다. 생성 command는 201이며, 그 사실을 registry에서 읽는다.
    const successStatusById = new Map(publicHttpOperationRegistry
      .map((operation) => [operation.operationId, operation.successStatuses]));
    for (const operation of operations) {
      const statuses = successStatusById.get(operation.operationId) ?? [];
      expect(statuses.length).toBeGreaterThan(0);
      for (const status of statuses) {
        expect(operation.responses[String(status)].content["application/json"].schema).toBeDefined();
      }
      expect(Object.values(operation.responses).some((response: any) =>
        response.content?.["application/problem+json"]?.schema)).toBe(true);
    }
    for (const operation of publicHttpOperationRegistry) {
      expect(document.paths[operation.openApiPath][operation.method].operationId)
        .toBe(operation.operationId);
    }
    const auction = document.paths[auctionV1Operations.find.path].get;
    expect(auction.parameters[0]).toMatchObject({
      name: "auctionId",
      in: "path",
      required: true,
      schema: { $ref: "#/components/schemas/AuctionId" },
    });
    expect(document.components.schemas.AuctionId).toMatchObject({
      type: "string",
      maxLength: 19,
      example: "9223372036854775807",
    });
    expect(document.components.schemas.AuctionId.description)
      .toContain("maximum 9223372036854775807");
    expect(document.components.schemas.AuctionId.description)
      .toContain("9223372036854775808 is rejected");
    expect(document.components.schemas.PositiveBigintText).toMatchObject({
      type: "string",
      maxLength: 19,
      example: "9223372036854775807",
    });
    expect(document.components.schemas.PositiveBigintText.description)
      .toContain("maximum 9223372036854775807");
    expect(document.components.schemas.PositiveBigintText.description)
      .toContain("9223372036854775808 is rejected");
    expect(auction.responses["200"].content["application/json"].schema).toEqual({
      $ref: "#/components/schemas/EatbidApiV1Auction",
    });
    expect(document.components.schemas.EatbidApiV1Auction.properties).toMatchObject({
      identity: { $ref: "#/components/schemas/PublicAuctionIdentity" },
      organization: { allOf: [{ $ref: "#/components/schemas/AuctionOrganization" }], nullable: true },
      schedule: { $ref: "#/components/schemas/AuctionSchedule" },
      pricing: { $ref: "#/components/schemas/AuctionPricing" },
      provenance: { $ref: "#/components/schemas/AuctionProvenance" },
    });
    expect(document.components.schemas.PublicAuctionIdentity.properties).toMatchObject({
      auctionId: { $ref: "#/components/schemas/PositiveBigintText" },
      revisionId: { $ref: "#/components/schemas/PositiveBigintText" },
    });
    expect(document.components.schemas.AuctionProvenance.properties).toMatchObject({
      observationId: { $ref: "#/components/schemas/PositiveBigintText" },
      normalizedRecordId: { $ref: "#/components/schemas/PositiveBigintText" },
    });
    expect(document.components.schemas.InstantText.example).toBe("2026-08-30T00:00:00Z");
    expect(document.components.schemas.AuctionPricing.example).toEqual({
      baseAmount: { amount: "123456789.00", currency: "KRW" },
      plannedAmount: null,
    });
    expect(auction.responses["404"].content["application/problem+json"].schema).toBeDefined();
    expect(auction.responses["503"].content["application/problem+json"].schema).toBeDefined();
  });

  test("생성 OpenAPI의 식별자 schema가 signed bigint 경계를 기계적으로 강제한다", async () => {
    const module = await import("./openapi");
    const document = module.createOpenApiDocument() as any;
    const accepted = ["1", "9223372036854775807"];
    const rejected = [
      "0",
      "01",
      "9223372036854775808",
      "9999999999999999999",
      "10000000000000000000",
    ];

    for (const schemaName of ["AuctionId", "PositiveBigintText"]) {
      const schema = document.components.schemas[schemaName];
      for (const value of accepted) expect(openApiStringSchemaAccepts(schema, value)).toBe(true);
      for (const value of rejected) expect(openApiStringSchemaAccepts(schema, value)).toBe(false);
    }
  });
});
