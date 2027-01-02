/**
 * @module 책임: 공개 operation마다 성능 기준(등급)을 선언하고 등급별 숫자를 한 표로 소유한다(ADR 0125). 서버 PR 검사(요청당 SQL 수·
 * 추정 읽는 행)와 정기 부하 시험(p95)이 같은 표를 읽는다.
 *
 * operation 정의(`defineOperation`)에 넣지 않고 옆 파일에 두는 이유: 기준은 wire 모양이 아니라 서비스 수준이고, 122개 정의 파일을
 * 한꺼번에 바꾸면 병렬 작업과 겹친다. 빠짐은 타입 대신 `operation-budgets.test.ts`가 registry와 맞대 막는다.
 */
import { milliseconds, type ElapsedMilliseconds } from "@eatbid/domain";

declare const statementCountBrand: unique symbol;
declare const estimatedRowCountBrand: unique symbol;

/** 요청 하나가 서버 연결로 보낸 SQL 문장 수다. */
export type StatementCount = number & { readonly [statementCountBrand]: "StatementCount" };
/** 운영 통계 아래에서 planner가 셈한, 요청 하나의 모든 문장이 읽는 행의 합이다. 실제 행이 아니다. */
export type EstimatedRowCount = number & { readonly [estimatedRowCountBrand]: "EstimatedRowCount" };

function nonNegativeInteger(value: number, label: string): number {
  if (!Number.isSafeInteger(value) || value < 0) throw new Error(`${label}는 0 이상의 정수여야 합니다: ${value}`);
  return value;
}

export const statementCount = (value: number): StatementCount => nonNegativeInteger(value, "SQL 문장 수") as StatementCount;
export const estimatedRowCount = (value: number): EstimatedRowCount => nonNegativeInteger(value, "추정 읽는 행") as EstimatedRowCount;

export type OperationBudgetTierName = "probe" | "session" | "list" | "detail" | "extension" | "analysis" | "write" | "operator";

export interface OperationBudgetTier {
  readonly description: string;
  /** warm 서버 시간의 p95다. 부하 시험(정기)이 지킨다. 브라우저 시간은 엣지 몫이 더 붙는다. */
  readonly serverP95: ElapsedMilliseconds;
  /** 요청당 SQL 문장 수 상한이다. PR 검사가 지킨다. */
  readonly maxStatements: StatementCount;
  /** 요청당 추정 읽는 행 상한이다. PR 검사가 지킨다. */
  readonly maxEstimatedRowsRead: EstimatedRowCount;
  /**
   * 캐시 선언이다. 정책 자체는 ADR 0113이 소유하고, 여기서는 그 결정을 operation 등급에 옮겨 적을 뿐 바꾸지 않는다.
   * `private-no-store`는 `/api/v1` 응답에 붙는 헤더, 서버 재사용은 결정 3의 공개 사실 port만이다. 헤더의 예외는 `getOpeningDay`의 200 응답 하나로,
   * 브라우저가 두었다가 매번 ETag로 다시 묻는다(`private, no-cache`, ADR 0134 결정 7).
   */
  readonly cache: "none" | "private-no-store";
  readonly serverReuse: "none" | "public-fact-port-only" | "forbidden";
}

/**
 * 등급 숫자는 ADR 0125 결정 6의 용량 모형(동시 1,000명 → 약 350 rps, 서버 풀 10의 50% 이하)에서 거꾸로 셈했다. 성수기 실측 전의 가정이며
 * 고칠 때는 `docs/operations/operation-budget.md`의 셈을 함께 고친다.
 */
export const operationBudgetTiers: Readonly<Record<OperationBudgetTierName, OperationBudgetTier>> = Object.freeze({
  probe: {
    description: "health 확인. 준비 확인은 마이그레이션 기록과 역할 카탈로그를 한 문장으로 읽는다",
    serverP95: milliseconds(50),
    maxStatements: statementCount(1),
    maxEstimatedRowsRead: estimatedRowCount(20_000),
    cache: "none",
    serverReuse: "none",
  },
  session: {
    description: "세션·내 계정 상태·작은 설정. 화면마다 부르므로 가장 싸야 한다",
    serverP95: milliseconds(100),
    maxStatements: statementCount(4),
    maxEstimatedRowsRead: estimatedRowCount(5_000),
    cache: "private-no-store",
    serverReuse: "forbidden",
  },
  list: {
    description: "화면 한 장의 목록·건수. 색인이나 mart를 읽는다",
    serverP95: milliseconds(300),
    maxStatements: statementCount(8),
    maxEstimatedRowsRead: estimatedRowCount(100_000),
    cache: "private-no-store",
    serverReuse: "public-fact-port-only",
  },
  detail: {
    description: "공고·학교·업체·지역 상세와 공용 분석 칸(mart 읽기)",
    serverP95: milliseconds(500),
    maxStatements: statementCount(12),
    maxEstimatedRowsRead: estimatedRowCount(200_000),
    cache: "private-no-store",
    serverReuse: "public-fact-port-only",
  },
  extension: {
    description: "확장이 eaT 화면 옆에서 공고 하나의 값을 묻는 길. 사용자가 eaT에서 기다린다",
    serverP95: milliseconds(500),
    maxStatements: statementCount(15),
    maxEstimatedRowsRead: estimatedRowCount(200_000),
    cache: "private-no-store",
    serverReuse: "forbidden",
  },
  analysis: {
    description: "사업장별 계산·장부·지역 분석. 응답이 계정마다 달라 응답 단위 재사용이 없다",
    serverP95: milliseconds(1_500),
    maxStatements: statementCount(25),
    maxEstimatedRowsRead: estimatedRowCount(1_000_000),
    cache: "private-no-store",
    serverReuse: "forbidden",
  },
  write: {
    description: "명령(POST·PUT·DELETE)",
    serverP95: milliseconds(300),
    maxStatements: statementCount(10),
    maxEstimatedRowsRead: estimatedRowCount(10_000),
    cache: "private-no-store",
    serverReuse: "forbidden",
  },
  operator: {
    description: "운영자 전용 화면. 사람 몇 명이 쓰므로 느슨하다",
    serverP95: milliseconds(3_000),
    maxStatements: statementCount(40),
    maxEstimatedRowsRead: estimatedRowCount(5_000_000),
    cache: "private-no-store",
    serverReuse: "forbidden",
  },
});

/**
 * 등급 기준을 넘는 operation의 허용이다. 별도 예외 목록을 두지 않고 그 operation 선언 안에 둔다(ADR 0042). 넘지 않는데 남은 허용은
 * PR 검사가 낡았다고 실패시킨다. `owner`는 고칠 issue, `reason`은 왜 지금은 넘는지다.
 */
export interface OperationBudgetExceedance {
  readonly statements?: StatementCount;
  readonly estimatedRowsRead?: EstimatedRowCount;
  readonly owner: `#${number}`;
  readonly reason: string;
}

export interface OperationBudget {
  readonly tier: OperationBudgetTierName;
  readonly exceeds?: OperationBudgetExceedance;
}

const tier = (name: OperationBudgetTierName): OperationBudget => ({ tier: name });

/** operationId → 기준. registry에 있는 operation은 빠짐없이, registry에 없는 id는 하나도 없어야 한다(operation-budgets.test.ts). */
export const operationBudgets: Readonly<Record<string, OperationBudget>> = Object.freeze({
  // 공고 목록·상세
  listOpenAuctions: tier("list"),
  summarizeOpenAuctions: tier("list"),
  findAuction: tier("detail"),
  getAuctionRoster: tier("detail"),
  getAuctionItemCells: tier("detail"),
  // 전국 하루는 명단을 공고마다 훑는다. 가장 많은 날(공고 4천 건)이 이 등급 안에 들어야 한다(ADR 0134 결정 7).
  getOpeningDay: tier("analysis"),
  listOpeningDays: tier("analysis"),
  getAuctionBidPosition: tier("analysis"),
  listCodes: tier("list"),
  listEligibilityAreas: tier("list"),
  previewRegionCoverage: tier("list"),
  // 공용 분석(mart)
  findAnalysisTimeSeries: tier("detail"),
  findAnalysisRegionOptions: tier("detail"),
  findAnalysisItemOptions: {
    tier: "detail",
    exceeds: { estimatedRowsRead: estimatedRowCount(1_200_000), owner: "#1011", reason: "품목 건수가 활성 회차 요약 build의 품목 다리표를 한 번 순차로 훑는다" },
  },
  findAnalysisOrganizationOptions: tier("detail"),
  findAnalysisHistory: tier("detail"),
  findAnalysisDistribution: tier("detail"),
  findAnalysisMonthly: tier("detail"),
  findFloorLineRegions: tier("detail"),
  findFloorLines: tier("detail"),
  listAreaAwardPoints: tier("detail"),
  listNationalAwardPoints: tier("analysis"),
  getNationalAreas: tier("list"),
  getAreaSummary: tier("detail"),
  getAreaDistribution: tier("detail"),
  listAreaOrganizations: tier("detail"),
  listAreaWinners: tier("detail"),
  getOrganizationProfile: tier("detail"),
  listOrganizationBidders: tier("detail"),
  listOrganizationAwardPoints: tier("detail"),
  listOrganizationRounds: tier("detail"),
  listOrganizationRoundHistory: tier("detail"),
  listAuctionRosters: tier("detail"),
  searchFirms: tier("list"),
  // 머리 찾기 칸(#938). 지역·학교는 메모리 목록에서, 열린 공고 번호는 오늘 목록 build 하나에서 찾는다.
  search: tier("list"),
  getFirmProfile: tier("detail"),
  listFirmBids: tier("detail"),
  // 세션·수집 표지·확장 호환
  getCurrentSession: tier("session"),
  getExtensionCompatibility: tier("session"),
  // 링크를 받은 사람이 여는 투찰 기록이다. 업체 하나의 12달 줄과 바로 다음 순위였던 공고를 읽는다.
  getFirmRecord: tier("detail"),
  getIntakeOpenings: tier("list"),
  getIntakeRegionCounts: tier("list"),
  getIntakeStatus: tier("session"),
  listIntakeFeed: tier("list"),
  listTodayIntake: tier("list"),
  // 내 계정
  initializeCurrentAccount: tier("write"),
  listMyBusinesses: tier("session"),
  registerMyBusiness: tier("write"),
  setMyBusinessLocation: tier("write"),
  clearMyBusinessLocation: tier("write"),
  revokeMyBusiness: tier("write"),
  getMyRegionPreference: tier("session"),
  putMyRegionPreference: tier("write"),
  findMyBidObservations: tier("analysis"),
  listMyFilterCombinations: tier("session"),
  countMyFilterCombinations: tier("list"),
  saveMyFilterCombination: tier("write"),
  deleteMyFilterCombination: tier("write"),
  getMyOperatorContact: tier("session"),
  getMyContactPhone: tier("session"),
  putMyContactPhone: tier("write"),
  getMyReadiness: tier("session"),
  markMyResultsSeen: tier("write"),
  // 오늘 판·결과·심화 분석(사업장별 계산)
  getMyBidBoard: {
    tier: "analysis",
    exceeds: { estimatedRowsRead: estimatedRowCount(1_200_000), owner: "#1667", reason: "아침 갱신과 맞춤 시장이 업체의 지난 투찰을 개찰 시각으로 좁히지 않고 이어 붙여 월별 분할을 모두 찾는다" },
  },
  getMyBidBoardFacets: tier("list"),
  listMyBidBoardArrivals: tier("list"),
  getBusinessAuctionLedger: {
    tier: "analysis",
    exceeds: { estimatedRowsRead: estimatedRowCount(3_900_000), owner: "#1363", reason: "넣은 공고마다 단독입찰 처리 방법을 최신 상세 해석에서 찾는다. 회차 요약이 그 코드를 함께 실으면 사라진다" },
  },
  getOrganizationAuctionLedger: tier("analysis"),
  getMyAuctionLedger: {
    tier: "analysis",
    exceeds: { estimatedRowsRead: estimatedRowCount(1_600_000), owner: "#1363", reason: "넣은 공고마다 단독입찰 처리 방법을 최신 상세 해석에서 찾는다. 회차 요약이 그 코드를 함께 실으면 사라진다" },
  },
  getMyResultPeriods: tier("analysis"),
  getMyWinnerRanking: tier("analysis"),
  getMyValueMethodWins: tier("analysis"),
  getMyNoticeValues: tier("analysis"),
  listMyNoticeValueStates: tier("analysis"),
  listMyRecentBidAreas: tier("list"),
  listMyEnteredAuctions: tier("list"),
  // 예상 행은 목록 상한 안이지만 실제 시간은 넣은 공고 수에 비례한다. 많이 넣는 사업장 10곳이면 0.2~0.8초라 목록 목표(300ms)를 약속할 수 없다(#1325).
  summarizeMyBidHistory: tier("analysis"),
  listMyResultAuctions: tier("analysis"),
  getMyHome: tier("analysis"),
  listMyAreaAwards: {
    tier: "analysis",
    exceeds: { estimatedRowsRead: estimatedRowCount(2_400_000), owner: "#1363", reason: "내 지역 공고마다 단독입찰 처리 방법을 최신 상세 해석에서 찾는다. 회차 요약이 그 코드를 함께 실으면 사라진다" },
  },
  getMyAreasOverview: tier("analysis"),
  getMyAreaRecord: tier("analysis"),
  getMyAuctionBidValues: tier("analysis"),
  getMyAuctionOutcome: tier("analysis"),
  getMyAuctionReplayValues: tier("analysis"),
  getMyOpeningDay: tier("analysis"),
  listMyOpeningDays: tier("analysis"),
  getMyAuctionModelValues: tier("analysis"),
  getMyOrganizationRecord: tier("analysis"),
  listMyOrganizationBids: tier("analysis"),
  getBusinessAreaAnalysis: tier("analysis"),
  // 확장
  getMyBusinessBidValue: tier("extension"),
  // 학교의 두 해 회차와 명단을 읽는다. 패널은 값을 먼저 그리고 이 답을 기다리지 않는다(#1389).
  getMyPanelNotice: tier("analysis"),
  // 최근 넣은 지역과 품목을 먼저 센다(`summarizeMyBidHistory`와 같은 까닭).
  listMyPanelTodayNotices: tier("analysis"),
  recordMyBusinessEatObservation: tier("write"),
  // 경로는 `me`지만 운영자 전용
  getMyBidReview: tier("operator"),
  findMyFloorBids: tier("operator"),
  findMyFloorRegion: tier("operator"),
  // 운영자 읽기
  listOperatorMarketSeats: tier("operator"),
  listOperatorWorkspaces: tier("operator"),
  searchOperatorFirms: tier("operator"),
  listOperatorRecentFirms: tier("operator"),
  getOperatorFirmLedger: tier("operator"),
  getOperatorContactSetting: tier("operator"),
  getOperatorAccountPass: tier("operator"),
  listOperatorCustomers: tier("operator"),
  getOperatorCustomer: tier("operator"),
  getOperatorCustomerContactPhone: tier("operator"),
  listOperatorCustomerChanges: tier("operator"),
  listOperatorCustomerNotes: tier("operator"),
  listOperatorFirmNotes: tier("operator"),
  listOperatorCustomerNoteMatches: tier("operator"),
  listOperatorTasks: tier("operator"),
  listOperatorCustomerSharedCustomers: tier("operator"),
  listOperatorSharedAttempts: tier("operator"),
  listOperatorFirmSharedCustomers: tier("operator"),
  listOperatorFirmSharedAttempts: tier("operator"),
  getOperatorValueOrderBoard: tier("operator"),
  listOperatorValueOrderNotices: tier("operator"),
  getOperatorFirm: tier("operator"),
  getOperatorFirmPhones: tier("operator"),
  getOperatorFirmRecordLink: tier("operator"),
  listOperatorFirmPhoneHolders: tier("operator"),
  getOperatorFirmList: tier("operator"),
  getOperatorFirmValueComparisons: tier("operator"),
  getOperatorFirmValueComparison: tier("operator"),
  getOperatorCallList: tier("operator"),
  getOperatorCallSheet: tier("operator"),
  getOperatorCallScript: tier("operator"),
  getOperatorBusinessAreas: tier("operator"),
  listOperatorUnsetBusinesses: tier("operator"),
  getOperatorBusinessSlots: tier("operator"),
  getOperatorTrialAccount: tier("operator"),
  getOperatorAccountSeats: tier("operator"),
  listOperatorSeats: tier("operator"),
  listValueCheckTargets: tier("operator"),
  getValueCheckScore: tier("operator"),
  getCollectionBoard: tier("operator"),
  getCollectionSourceDetail: tier("operator"),
  // 운영자 명령
  grantMarketSeat: tier("write"),
  extendMarketSeat: tier("write"),
  revokeMarketSeat: tier("write"),
  recordOperatorRecentFirm: tier("write"),
  putOperatorContactSetting: tier("write"),
  designateLearnedFirm: tier("write"),
  grantAccountPass: tier("write"),
  extendAccountPass: tier("write"),
  cancelAccountPass: tier("write"),
  terminateAccountPass: tier("write"),
  bulkExtendAccountPasses: tier("write"),
  renameOperatorCustomer: tier("write"),
  revokeOperatorCustomerBusiness: tier("write"),
  addOperatorTrialBusiness: tier("write"),
  dismissOperatorNewCustomer: tier("write"),
  addOperatorCustomerNote: tier("write"),
  addOperatorFirmNote: tier("write"),
  retractOperatorNote: tier("write"),
  setOperatorFirmDecline: tier("write"),
  setOperatorFirmListRule: tier("write"),
  saveOperatorFirmPhone: tier("write"),
  removeOperatorFirmPhone: tier("write"),
  chooseOperatorFirmPhone: tier("write"),
  issueOperatorFirmRecordLink: tier("write"),
  revokeOperatorFirmRecordLink: tier("write"),
  setOperatorFirmPhone: tier("write"),
  clearOperatorFirmPhone: tier("write"),
  addOperatorCallListFirm: tier("write"),
  removeOperatorCallListFirm: tier("write"),
  setOperatorCallListOrder: tier("write"),
  holdOperatorFirm: tier("write"),
  startOperatorCall: tier("write"),
  leaveOperatorCall: tier("write"),
  recordOperatorCallResult: tier("write"),
  setOperatorCallScript: tier("write"),
  setOperatorBusinessAreas: tier("write"),
  setOperatorBusinessSlots: tier("write"),
  addOperatorAccountSeats: tier("write"),
  removeOperatorAccountSeat: tier("write"),
  addValueCheckTarget: tier("write"),
  removeValueCheckTarget: tier("write"),
  // probe
  healthLive: tier("probe"),
  healthReady: tier("probe"),
});

/** 등급 숫자에 그 operation의 허용을 얹은, 실제로 맞댈 상한이다. */
export function effectiveOperationBudget(operationId: string): {
  readonly tier: OperationBudgetTierName;
  readonly maxStatements: StatementCount;
  readonly maxEstimatedRowsRead: EstimatedRowCount;
  readonly serverP95: ElapsedMilliseconds;
  readonly exceeds: OperationBudgetExceedance | undefined;
} {
  const budget = operationBudgets[operationId];
  if (budget === undefined) throw new Error(`성능 기준이 선언되지 않은 operation: ${operationId}`);
  const spec = operationBudgetTiers[budget.tier];
  return {
    tier: budget.tier,
    maxStatements: budget.exceeds?.statements ?? spec.maxStatements,
    maxEstimatedRowsRead: budget.exceeds?.estimatedRowsRead ?? spec.maxEstimatedRowsRead,
    serverP95: spec.serverP95,
    exceeds: budget.exceeds,
  };
}
