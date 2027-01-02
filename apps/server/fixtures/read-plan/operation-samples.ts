/**
 * @module 책임: 읽기 operation마다 운영 요청과 같은 모양의 대표 요청 하나를 적는다(ADR 0125 결정 3). operation 성능 검사가 이 요청을
 * 실제 HTTP로 보내 요청당 SQL 수와 추정 읽는 행을 잰다.
 *
 * 대표 요청은 화면이 실제로 보내는 꼴 중 무거운 쪽을 고른다(업체 10곳 계정, 가장 바쁜 업체·기관·지역, 열두 달 창). 새 읽기 operation이
 * 여기 없으면 검사가 실패한다 — 기준을 선언만 하고 재지 않는 operation을 남기지 않는다.
 */
import { maxAuctionRosterIds, type PublicHttpOperation } from "@eatbid/contracts";

import type { PlanSamples } from "./plan-samples";

export interface OperationSampleContext {
  readonly samples: PlanSamples;
  readonly workspaceId: bigint;
  /** 같은 공고에 함께 넣은 다른 고객 작업공간 */
  readonly counterpartWorkspaceId: bigint;
  /** 이 계정의 등록 사업장. 첫째가 가장 바쁜 업체다. */
  readonly businessIds: readonly bigint[];
  readonly supplierPartyIds: readonly bigint[];
  /** 지금 열린 공고 하나(열린 공고 스냅숏에서 고름) */
  /** 마감 전이고 하한 90%이며 계정의 자리에 열린 공고 하나와, 그런 공고들(최대 100건)이다. */
  readonly openAttemptId: bigint;
  readonly openAttemptIds: readonly bigint[];
  readonly openBidNo: string;
  /** 표본 기관의 활성 회차 요약 build 안 최근 회차(학교 판이 보내는 묶음) */
  readonly observationAttempts: readonly { readonly attemptId: string; readonly revisionId: string }[];
  readonly snapshotBuildId: bigint;
  readonly roundSummaryBuildId: bigint;
  /** KST 날짜 `YYYY-MM-DD`: 표본 "지금"과 그 열두 달 앞 */
  readonly today: string;
  readonly yearAgo: string;
  /** `YYYY-MM`: 이번 달과 열한 달 앞 */
  readonly month: string;
  readonly monthYearAgo: string;
  readonly valueCheckTargetId: bigint;
  readonly collectionSourceId: bigint;
  /** 열려 있는 투찰 기록 링크 하나의 값(ADR 0163) */
  readonly firmRecordToken: string;
}

export interface OperationSampleRequest {
  readonly path?: Record<string, string>;
  readonly query?: Record<string, unknown>;
  readonly body?: unknown;
}

type Sample = (context: OperationSampleContext) => OperationSampleRequest;

/** 대표 요청을 계약의 주소로 만든다. 계약과 맞지 않으면 던진다. */
export function sampleRequestPath(operation: PublicHttpOperation, sample: OperationSampleRequest): string {
  // registry 원소의 path 타입이 operation마다 달라 합집합에서는 인자 타입이 never로 줄어든다. 검증은 buildPath 안의 schema가 한다.
  const buildPath = operation.buildPath as (input: { readonly path: unknown; readonly query?: unknown }) => string;
  // path 변수가 없는 operation 중 일부는 path schema가 빈 객체, 일부는 undefined다. 계약이 받는 쪽을 넘긴다.
  const path = sample.path ?? (operation.pathSchema.safeParse(undefined).success ? undefined : {});
  const query = sample.query ?? (operation.querySchema.safeParse(undefined).success ? undefined : {});
  return buildPath({ path, query });
}

const id = (value: bigint): string => value.toString();

/** 분석 조회 묶음이 공유하는 조건이다. 화면의 기본값(열두 달, 개찰일 기준, 전국 비교)이다. */
function analysisQuery(context: OperationSampleContext): Record<string, unknown> {
  return {
    organizationId: id(context.samples.organizationId),
    from: context.yearAgo,
    to: context.today,
    dateBasis: "opened",
    comparisonScope: "national",
    floorRate: context.samples.floorRate,
    awardMethodCodeValueId: id(context.samples.awardMethodCodeValueId),
  };
}

function floorQuery(context: OperationSampleContext): Record<string, unknown> {
  return { from: context.yearAgo, to: context.today, floorRate: context.samples.floorRate };
}

export const operationSamples: Readonly<Record<string, Sample>> = {
  // 공고
  // 넣을 공고 한 쪽(100줄)이다. 전국 범위에 하한율·지역 모름 빼기와 개찰 시각(#1246), 읽어 낸 품목(ADR 0138), eaT 공고 id(#1446)까지 묻는 꼴이 가장 무겁다.
  listOpenAuctions: () => ({
    query: {
      state: "open",
      limit: 100,
      floorRate: "90",
      eligibilityUnknown: "exclude",
      items: ["육류"],
      itemUnknown: "include",
      include: ["opens-at", "item-reading", "external-bid-id"],
    },
  }),
  // 넣을 공고 칩·막대 수다. 지역을 고르지 않은 전국 범위에서 고른 지역 묶음 수와 시도 전체를 더한 수까지 묻는 꼴이 가장 무겁다(#1246·#1334).
  summarizeOpenAuctions: (context) => ({
    query: {
      state: "open",
      calendarFrom: context.today,
      calendarTo: context.today,
      include: ["facets", "area-with-sido", "item-reading"],
      facetAreas: [id(context.samples.eligibilityAreaCodeValueId)],
    },
  }),
  // 공고 상세 머리가 재공고(#1245)와 읽어 낸 품목(ADR 0138)까지 묻는 꼴이다.
  findAuction: (context) => ({
    path: { auctionId: id(context.samples.auctionAttemptId) },
    query: { include: ["rebid", "item-reading"] },
  }),
  // 다시 보기가 번호와 후보까지 묻는 꼴이다(#1293).
  getAuctionRoster: (context) => ({ path: { auctionId: id(context.samples.auctionAttemptId) }, query: { include: "draw" } }),
  // 시도를 고르지 않은 전국 하루가 가장 무겁다(#1293).
  getOpeningDay: (context) => ({ path: { day: context.today } }),
  listOpeningDays: () => ({}),
  // 하루 그림이 넣은 순서를 읽을 때의 최대 48건이다(#1293). 표본 기관의 최근 회차로 채우며, 회차가 모자라면 있는 만큼 묻는다.
  listAuctionRosters: (context) => ({
    query: { ids: [id(context.samples.auctionAttemptId), ...context.observationAttempts.map((attempt) => attempt.attemptId)].slice(0, maxAuctionRosterIds) },
  }),
  getAuctionItemCells: (context) => ({ path: { auctionId: id(context.samples.auctionAttemptId) } }),
  getAuctionBidPosition: (context) => ({ path: { auctionId: id(context.openAttemptId) }, query: { include: "morning-habit" } }),
  listCodes: () => ({ path: { scheme: "eat:auction-location-sigungu" } }),
  listEligibilityAreas: () => ({}),
  previewRegionCoverage: (context) => ({ body: { codeValueIds: [id(context.samples.sigunguCodeValueId)] } }),
  // 공용 분석
  findAnalysisTimeSeries: (context) => ({ query: analysisQuery(context) }),
  // 조건 막대의 판 셋이다(#1011). 지역 판은 시도를 펼친 꼴(시군구까지 센다)로 잰다.
  findAnalysisRegionOptions: (context) => ({ query: { ...analysisQuery(context), sido: id(context.samples.sidoCodeValueId) } }),
  // 읽어 낸 품목까지 세는 꼴이 더 무겁다(ADR 0138).
  findAnalysisItemOptions: (context) => ({ query: { ...analysisQuery(context), include: ["item-reading"] } }),
  findAnalysisOrganizationOptions: (context) => ({ query: analysisQuery(context) }),
  findAnalysisHistory: (context) => ({ query: { ...analysisQuery(context), population: "comparison", include: ["item-reading"] } }),
  // 공고 상세 첫 화면의 꼴이다 — 기초금액 대비 축과 요약(가운데 값·기준보다 낮은 수)(#1245). 읽어 낸 품목까지 보는 꼴이 더 무겁다(ADR 0138).
  findAnalysisDistribution: (context) => ({
    query: { ...analysisQuery(context), rateBasis: "base", include: ["summary", "item-reading"], below: "88.0000" },
  }),
  findAnalysisMonthly: (context) => ({ query: { ...analysisQuery(context), rateBasis: "base" } }),
  findFloorLineRegions: (context) => ({ query: floorQuery(context) }),
  findFloorLines: (context) => ({
    query: { ...floorQuery(context), regionScheme: "eat:auction-location-sigungu", regionCodeValueId: id(context.samples.sigunguCodeValueId), include: "ranks" },
  }),
  listAreaAwardPoints: (context) => ({ path: { eligibilityAreaId: id(context.samples.eligibilityAreaCodeValueId) } }),
  // 크게 보기가 보내는 가장 무거운 꼴이다 — 전국, 열두 달, 품목 거름과 달별 가운데까지.
  listNationalAwardPoints: () => ({ query: { period: "12m", items: ["육류"], itemUnrestricted: "include", include: ["monthly"] } }),
  getNationalAreas: () => ({}),
  getAreaSummary: (context) => ({ path: { eligibilityAreaId: id(context.samples.eligibilityAreaCodeValueId) } }),
  getAreaDistribution: (context) => ({ path: { eligibilityAreaId: id(context.samples.eligibilityAreaCodeValueId) } }),
  listAreaOrganizations: (context) => ({ path: { eligibilityAreaId: id(context.samples.eligibilityAreaCodeValueId) } }),
  listAreaWinners: (context) => ({ path: { eligibilityAreaId: id(context.samples.eligibilityAreaCodeValueId) } }),
  getOrganizationProfile: (context) => ({ path: { organizationId: id(context.samples.organizationId) } }),
  // 공고 상세 `이 학교 최다 낙찰`의 무거운 꼴이다 — 24달, 품목 거름, 하한 나눔(#1245).
  listOrganizationBidders: (context) => ({
    path: { organizationId: id(context.samples.organizationId) },
    query: { period: "24m", items: ["육류"], itemUnknown: "include", include: ["floor-split"] },
  }),
  // 공고 상세 첫 화면이 같은 품목 최근 12건의 점과 함께 부르는 꼴이다(#1245).
  listOrganizationRounds: (context) => ({
    path: { organizationId: id(context.samples.organizationId) },
    query: { period: "24m", items: ["육류"], include: ["points"], pointsLimit: 12 },
  }),
  // 펼친 지난 낙찰이 품목을 고르지 않고 부르는 꼴이다(#1612). 품목을 고르면 읽는 회차가 줄어든다.
  listOrganizationRoundHistory: (context) => ({ path: { organizationId: id(context.samples.organizationId) }, query: {} }),
  listOrganizationAwardPoints: (context) => ({ path: { organizationId: id(context.samples.organizationId) } }),
  // 두 글자 검색어가 가장 흔하고 가장 넓다(업체 찾기 기획).
  searchFirms: () => ({ query: { q: "합성" } }),
  // 머리 찾기는 숫자 여섯 자리가 세 묶음을 모두 부르는 가장 넓은 요청이다(#938). 학교 목록은 첫 요청에 build 하나를 모아 pod에 둔다.
  search: () => ({ query: { q: "706941" } }),
  getFirmProfile: (context) => ({ path: { supplierPartyId: id(context.samples.supplierPartyId) }, query: { bundle: "all" } }),
  listFirmBids: (context) => ({ path: { supplierPartyId: id(context.samples.supplierPartyId) } }),
  // 세션·수집 표지·확장 호환
  getCurrentSession: () => ({ query: { include: "operator" } }),
  getExtensionCompatibility: () => ({ query: { version: "1.0.0" } }),
  // 홈이 `○○까지 반영` 시각까지 함께 묻는 꼴이 가장 무겁다(#1243).
  getIntakeStatus: () => ({ query: { include: ["visible-through"] } }),
  // 홈 전국 칸의 새 공고 펼침이 보내는 꼴이 가장 무겁다 — 회차 묶음 쪽에 최근 목록(품목 거름)과 품목 수를 함께 센다(#1243).
  listTodayIntake: () => ({ query: { kind: "notices", include: ["item", "recent", "item-counts"], items: ["육류"] } }),
  // 개찰 예정 수는 입력이 없다. 회차 요약 (build, 개찰 시각) 색인 범위 두 번이다(#1243).
  getIntakeOpenings: () => ({}),
  // 홈 전국 현황판의 지도·타일 건수다. 입력이 없고 두 갈래의 오늘 줄과 오늘 개찰 줄을 한 번에 센다(#1182).
  getIntakeRegionCounts: () => ({}),
  // 홈 전국 현황판의 첫 목록이다. 거르지 않은 첫 쪽이 가장 무겁다 — 두 갈래의 오늘 줄 전부를 묶고 묶음마다 앞줄에 공고 사실을 붙인다(#1182).
  listIntakeFeed: () => ({}),
  // 내 계정
  listMyBusinesses: () => ({ query: { include: "supplier-label" } }),
  getMyRegionPreference: () => ({}),
  findMyBidObservations: (context) => ({
    path: { businessId: id(context.businessIds[0] ?? 0n) },
    body: {
      organizationId: id(context.samples.organizationId),
      buildId: id(context.roundSummaryBuildId),
      attempts: context.observationAttempts,
    },
  }),
  listMyFilterCombinations: () => ({}),
  countMyFilterCombinations: () => ({ query: { state: "open" } }),
  getMyOperatorContact: () => ({}),
  getMyContactPhone: () => ({}),
  getMyReadiness: () => ({}),
  // 오늘 판·결과·심화 분석
  // 대표 요청은 화면이 보내는 가장 무거운 꼴이다(#1046). 넣을 공고는 사업장 값 칸, 내 공고는 아침 갱신·사업장 값을 받는다 — 둘을 합친 꼴이 두 화면의 위다.
  // 값 모델 목록(ADR 0124, `value-models`)도 넣을 공고가 받으므로 함께 잰다.
  getMyBidBoard: () => ({ query: { areaBasis: "business", include: ["morning-habit", "business-values", "business-cells", "value-models"] } }),
  getMyBidBoardFacets: () => ({}),
  listMyBidBoardArrivals: (context) => ({ query: { sinceBuildId: id(context.snapshotBuildId) } }),
  getBusinessAuctionLedger: (context) => ({
    path: { businessId: id(context.businessIds[0] ?? 0n) },
    // 성적 화면은 이용권 전 값(`before-pass`)을 함께 받는다(#1046).
    query: { fromMonth: context.monthYearAgo, throughMonth: context.month, include: "before-pass" },
  }),
  getOrganizationAuctionLedger: (context) => ({ path: { organizationId: id(context.samples.organizationId) }, query: { include: "winner" } }),
  getMyAuctionLedger: () => ({}),
  // 결과 기간 집계는 2017년 12월부터 이번 달까지 사업장 10곳 전부를 센다 — 가장 무거운 요청이다(#1174). 덧붙일 칸을 모두 고르면 가장
  // 가까운 공고의 장부 읽기와 점의 방식 값까지 더한다(#1244).
  getMyResultPeriods: () => ({ query: { include: ["won-amount", "near-miss", "points", "point-methods"] } }),
  // 낙찰 업체 순위는 홈 펼침이 보내는 꼴이 가장 무겁다 — 사업장 10곳 12달에 달마다 누적 순위까지 센다(#1242).
  getMyWinnerRanking: () => ({ query: { include: ["cumulative"] } }),
  // 값 방식 집계는 홈 펼침이 놓친 공고 첫 쪽까지 함께 보내는 꼴이 가장 무겁다 — 방식 넷의 12달 셈과 장부 읽기 한 번이다(#1241).
  getMyValueMethodWins: () => ({ query: { missedMethod: "selected", include: ["businesses", "years", "title"] } }),
  // 결과 공고 목록은 `전체` 기간에 찾기와 비교 거름, 건수를 함께 쓴 꼴이 가장 무겁다 — 구간 전체의 기관 이름과 방식 넷의 재생 값을 읽는다(#1244).
  listMyResultAuctions: () => ({ query: { q: "학교", compare: "differs", method: "k2", include: "counts" } }),
  // 홈은 사업장 10곳 전부를 고르고 내 지역까지 묻는 꼴이 가장 무겁다(놓쳤지만 eatbid면 낙찰 12달 셈, 지난달 첫날부터의 줄·개찰 전 참여 수, 최근 1년
  // 넣은 공고의 시도, 오늘 마감하는 내 공고의 마감 시각, #1240·#1182·#1546). 화면이 보내는 꼴이기도 하다.
  getMyHome: () => ({ query: { include: ["region", "collected", "closing-today"] } }),
  listMyAreaAwards: () => ({}),
  getMyAreasOverview: () => ({}),
  getMyAreaRecord: (context) => ({ path: { eligibilityAreaId: id(context.samples.eligibilityAreaCodeValueId) } }),
  // 공고 상세는 값 모델 목록(ADR 0124)까지 받는다.
  // 보이는 쪽 100건이다.
  getMyNoticeValues: (context) => ({ query: { ids: context.openAttemptIds.map(id) } }),
  // 보이는 쪽 값과 같은 읽기다. 장부 쓰기만 없다(#1546).
  listMyNoticeValueStates: (context) => ({ query: { ids: context.openAttemptIds.map(id) } }),
  listMyRecentBidAreas: () => ({ query: {} }),
  listMyEnteredAuctions: () => ({ query: { include: ["amounts"] } }),
  // 사업장을 고르지 않은 꼴이 계정의 사업장 전부다. 합성 자료에 업체 회차·참가제한지역 회차 build가 없어 계보 셋만 읽고 끝나며, 세는 SQL은
  // 읽기 시나리오(plan-scenarios)가 업체 하나로 본다(#1325).
  summarizeMyBidHistory: () => ({ query: {} }),
  getMyAuctionBidValues: (context) => ({ path: { auctionId: id(context.openAttemptId) }, query: { include: ["value-models"] } }),
  // 개찰 전 칸까지 묻는 열린 공고다(#1245). 넣을 공고와 같은 값 고르기·장부 쓰기를 타는 가장 무거운 꼴이고, 개찰 뒤 결과 경로는 읽기 시나리오가 잰다.
  getMyAuctionOutcome: (context) => ({ path: { auctionId: id(context.openAttemptId) }, query: { include: ["before-pass", "before-opening"] } }),
  // 상세 eatbid 줄(#1175)이 보내는 가장 무거운 꼴이다: 가장 바쁜 업체에 이번 회차·열린 공고와 분석판 지난 회차를 한 번에 묻는다.
  getMyAuctionReplayValues: (context) => ({
    query: {
      businessId: id(context.businessIds[0] ?? 0n),
      auctionId: [...new Set([
        id(context.samples.auctionAttemptId),
        id(context.openAttemptId),
        ...context.observationAttempts.map((attempt) => attempt.attemptId),
      ])].slice(0, 100),
    },
  }),
  getMyOpeningDay: (context) => ({ path: { day: context.today } }),
  listMyOpeningDays: () => ({}),
  // 상세 방식별 지난 값(#1197)이 보내는 가장 무거운 꼴이다: 사업장 10곳 전부에 같은 공고 묶음을 모든 방식으로 한 번에 묻는다.
  getMyAuctionModelValues: (context) => ({
    query: {
      businessId: context.businessIds.slice(0, 10).map(id),
      auctionId: [...new Set([
        id(context.samples.auctionAttemptId),
        id(context.openAttemptId),
        ...context.observationAttempts.map((attempt) => attempt.attemptId),
      ])].slice(0, 100),
    },
  }),
  getMyOrganizationRecord: (context) => ({ path: { organizationId: id(context.samples.organizationId) } }),
  listMyOrganizationBids: (context) => ({ path: { organizationId: id(context.samples.organizationId) } }),
  getBusinessAreaAnalysis: (context) => ({
    path: { businessId: id(context.businessIds[0] ?? 0n) },
    query: { fromMonth: context.monthYearAgo, throughMonth: context.month, floorRate: context.samples.floorRate },
  }),
  // 확장
  // 확장이 보내는 꼴이다(#1046). 사업장 값과 공고 머리를 함께 받는다. 값 모델 목록(`value-models`)은 이 operation에 묻는 화면이 없다.
  getMyBusinessBidValue: (context) => ({
    path: { businessId: id(context.businessIds[0] ?? 0n) },
    query: { bidNo: context.openBidNo, include: ["business-value", "auction-context"] },
  }),
  // 열린 공고에 물으면 이 학교의 두 해 회차까지 읽는다. 덧붙일 칸을 모두 물은 가장 무거운 꼴이다. 마감 공고를 찾는 SQL은 읽기 시나리오가 잰다(#1389).
  getMyPanelNotice: (context) => ({
    path: { businessId: id(context.businessIds[0] ?? 0n) },
    query: { bidNo: context.openBidNo, include: ["without-pass", "my-businesses", "recent-year", "item-label"] },
  }),
  listMyPanelTodayNotices: () => ({}),
  // 운영자 전용(`me` 경로 포함)
  getMyBidReview: (context) => ({ query: { month: context.month } }),
  findMyFloorBids: (context) => ({
    query: { ...floorQuery(context), regionScheme: "eat:auction-location-sigungu", regionCodeValueId: id(context.samples.sigunguCodeValueId) },
  }),
  findMyFloorRegion: (context) => ({ query: floorQuery(context) }),
  listOperatorMarketSeats: () => ({}),
  listOperatorSeats: () => ({}),
  getOperatorTrialAccount: () => ({}),
  getOperatorAccountSeats: (context) => ({ path: { workspaceId: id(context.workspaceId) } }),
  listOperatorWorkspaces: () => ({}),
  searchOperatorFirms: () => ({ query: { q: "합성" } }),
  listOperatorRecentFirms: () => ({}),
  getOperatorFirmList: () => ({}),
  listOperatorFirmPhoneHolders: () => ({}),
  getOperatorFirmValueComparisons: () => ({}),
  getOperatorFirmValueComparison: (context) => ({ path: { supplierPartyId: id(context.samples.supplierPartyId) } }),
  getOperatorCallList: () => ({}),
  getOperatorCallSheet: (context) => ({ path: { supplierPartyId: id(context.samples.supplierPartyId) } }),
  getOperatorCallScript: () => ({}),
  getOperatorFirmLedger: (context) => ({
    path: { supplierPartyId: id(context.samples.supplierPartyId) },
    query: { fromMonth: context.monthYearAgo, throughMonth: context.month },
  }),
  getOperatorContactSetting: () => ({}),
  getOperatorAccountPass: (context) => ({ path: { workspaceId: id(context.workspaceId) } }),
  getOperatorBusinessSlots: (context) => ({ path: { workspaceId: id(context.workspaceId) } }),
  listOperatorCustomers: () => ({}),
  getOperatorCustomer: (context) => ({ path: { workspaceId: id(context.workspaceId) } }),
  getOperatorCustomerContactPhone: (context) => ({ path: { workspaceId: id(context.workspaceId) }, query: { include: "contact-name" } }),
  listOperatorCustomerChanges: (context) => ({ path: { workspaceId: id(context.workspaceId) } }),
  listOperatorCustomerNotes: (context) => ({ path: { workspaceId: id(context.workspaceId) } }),
  listOperatorFirmNotes: (context) => ({ path: { supplierPartyId: id(context.samples.supplierPartyId) } }),
  listOperatorCustomerNoteMatches: () => ({ query: { q: "연락" } }),
  listOperatorTasks: () => ({ query: { include: "shared" } }),
  listOperatorCustomerSharedCustomers: (context) => ({ path: { workspaceId: id(context.workspaceId) } }),
  listOperatorSharedAttempts: (context) => ({
    path: { workspaceId: id(context.workspaceId), businessId: id(context.businessIds[0] ?? 0n) },
    query: { with: id(context.counterpartWorkspaceId) },
  }),
  listOperatorFirmSharedCustomers: (context) => ({ path: { supplierPartyId: id(context.samples.supplierPartyId) } }),
  listOperatorFirmSharedAttempts: (context) => ({
    path: { supplierPartyId: id(context.samples.supplierPartyId) },
    query: { with: id(context.counterpartWorkspaceId) },
  }),
  getOperatorValueOrderBoard: (context) => ({ query: { month: context.month } }),
  listOperatorValueOrderNotices: (context) => ({ query: { month: context.month, limit: 20 } }),
  getOperatorFirm: (context) => ({ path: { supplierPartyId: id(context.samples.supplierPartyId) } }),
  getOperatorFirmPhones: (context) => ({ path: { supplierPartyId: id(context.samples.supplierPartyId) } }),
  getOperatorFirmRecordLink: (context) => ({ path: { supplierPartyId: id(context.samples.supplierPartyId) } }),
  getFirmRecord: (context) => ({ path: { token: context.firmRecordToken } }),
  getOperatorBusinessAreas: (context) => ({ path: { workspaceId: id(context.workspaceId) } }),
  listOperatorUnsetBusinesses: () => ({}),
  listValueCheckTargets: () => ({}),
  getValueCheckScore: (context) => ({ path: { valueCheckTargetId: id(context.valueCheckTargetId) } }),
  getCollectionBoard: () => ({}),
  getCollectionSourceDetail: (context) => ({ path: { collectionSourceId: id(context.collectionSourceId) } }),
  // probe
  healthLive: () => ({}),
  healthReady: () => ({}),
};
