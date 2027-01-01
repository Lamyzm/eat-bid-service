/** @module 책임: 조달 기능의 use case와 HTTP controller를 주입 토큰에 연결하는 Nest 조립만 담당한다. */
import { Module } from "@nestjs/common";
import { FIRM_SEARCH_DAILY_LIMIT } from "@eatbid/contracts";
import type { AuctionReader } from "./application/auction-reader";
import type { AuctionRosterReader } from "./application/auction-roster-reader";
import { CachedAuctionLedgerReader } from "./infrastructure/caching/cached-auction-ledger-reader";
import { CachedAuctionRosterReader } from "./infrastructure/caching/cached-auction-roster-reader";
import { GetAuctionRoster } from "./application/get-auction-roster";
import { AuctionRosterController } from "./presentation/http/auction-roster.controller";
import { AuctionBidPositionController } from "./presentation/http/auction-bid-position.controller";
import { DecideMarketPick } from "./application/decide-market-pick";
import { DecideLearnedPick } from "./application/decide-learned-pick";
import { DecideFirmValueModels } from "./application/decide-firm-value-models";
import { WarmSegmentParticipation } from "./application/warm-segment-participation";
import { DecideSegmentPick } from "./application/decide-segment-pick";
import { DecideValueModelSelection } from "./application/decide-value-model-selection";
import { ValueReads } from "./shared/value-reads/application/value-reads";
import { ACCOUNT_VALUE_GATE, type AccountValueGate } from "./shared/value-split/application/account-value-gate";
import { DecideAccountValues } from "./shared/value-split/application/decide-account-values";
import { DecideTicketValues } from "./shared/value-split/application/decide-ticket-values";
import { WarmPastSplits } from "./past-split-warmup/application/warm-past-splits";
import { DrizzleSplitWorkspaceReader } from "./past-split-warmup/infrastructure/drizzle/drizzle-split-workspace-reader";
import { DrizzleTicketStore } from "./shared/value-split/infrastructure/drizzle/drizzle-ticket-store";
import { DrizzleValueSplitStore } from "./shared/value-split/infrastructure/drizzle/drizzle-value-split-store";
import { isTransientDatabaseError } from "../../platform/database/transient-database-error";
import type { SegmentMarketReader } from "./application/segment-market-reader";
import type { ValueCheckScoreReader } from "./application/value-check-score-reader";
import type { LearnedPickFirmsReader, LearnedPickReader } from "./application/learned-pick-reader";
import { AccountLearnedFirmReader } from "./application/account-learned-firm";
import type { LearnedPickDesignationStore } from "./application/learned-pick-designation-store";
import { LearnedPickModule } from "./learned-pick.module";
import { BusinessAreaModule } from "./business-area.module";
import { ValueCheckModule } from "./value-check.module";
import { DecideMorningHabitPick } from "./application/decide-morning-habit-pick";
import type { MorningHabitReader } from "./application/morning-habit-reader";
import { CheckAuctionAmountAccess } from "../entitlement/application/auction-amount-access";
import { EntitlementModule } from "../entitlement/entitlement.module";
import { FindAuctionBidPosition } from "./application/find-auction-bid-position";
import { GetMyBidBoard } from "./application/get-my-bid-board";
import { GetBusinessBidValue } from "./application/get-business-bid-value";
import { BusinessBidValueController } from "./presentation/http/business-bid-value.controller";
import { MyBidBoardController } from "./presentation/http/my-bid-board.controller";
import { MyBidBoardConditionsController } from "./presentation/http/bid-board-conditions.controller";
import { GetMyBidBoardFacets } from "./application/get-my-bid-board-facets";
import { ListMyBidBoardArrivals } from "./application/list-my-bid-board-arrivals";
import type { BidBoardArrivalReader } from "./application/bid-board-arrival-reader";
import type { BidBoardFacetReader } from "./application/bid-board-facet-reader";
import type { BidBoardItemHistoryReader } from "./application/bid-board-item-history-reader";
import { MyBidReviewController } from "./presentation/http/my-bid-review.controller";
import { GetMyBidReview } from "./application/get-my-bid-review";
import { GetAuctionLedger } from "./application/get-auction-ledger";
import { GetOperatorFirmLedger } from "./application/get-operator-firm-ledger";
import { GetAreaAnalysis } from "./application/get-area-analysis";
import type { AreaAnalysisReader } from "./application/area-analysis-reader";
import type { AuctionLedgerReader } from "./application/auction-ledger-reader";
import { AuctionLedgerController } from "./presentation/http/auction-ledger.controller";
import { MyAuctionLedgerController } from "./presentation/http/my-auction-ledger.controller";
import { MyAuctionReplayValuesController } from "./presentation/http/my-auction-replay-values.controller";
import { MyResultPeriodsController } from "./presentation/http/my-result-periods.controller";
import { MyWinnerRankingController } from "./presentation/http/my-winner-ranking.controller";
import { MyValueMethodWinsController } from "./presentation/http/my-value-method-wins.controller";
import { MyResultAuctionsController } from "./result-auctions/presentation/http/my-result-auctions.controller";
import { MyHomeController } from "./presentation/http/my-home.controller";
import { MyAreaAwardsController } from "./presentation/http/area-awards.controller";
import { AreaMarketController, MyAreasController } from "./presentation/http/area-market.controller";
import { AreaMarket } from "./application/area-market";
import { MyAreaMarket } from "./application/area-market-mine";
import type { AreaMarketReader } from "./application/area-market-reader";
import { AwardPointsController } from "./presentation/http/award-points.controller";
import { NationalAwardPointsController } from "./presentation/http/national-award-points.controller";
import { OrganizationDetailController } from "./presentation/http/organization-detail.controller";
import { FirmDetailController } from "./presentation/http/firm-detail.controller";
import { HeadSearchController } from "./presentation/http/head-search.controller";
import { SearchHead } from "./application/head-search";
import type { HeadSearchReader } from "./application/head-search-reader";
import { BuildScopedOrganizationDirectory } from "./infrastructure/caching/build-scoped-organization-directory";
import { GetFirmDetail } from "./application/firm-detail";
import { SearchFirms } from "./application/search-firms";
import type { FirmDetailReader, FirmSearchUsageStore } from "./application/firm-detail-reader";
import { OrganizationRecordController } from "./presentation/http/organization-record.controller";
import { GetOrganizationDetail, ListOrganizationAwardPoints } from "./application/organization-detail";
import type { OrganizationDetailReader } from "./application/organization-detail-reader";
import { GetMyOrganizationRecord } from "./application/organization-record";
import { AuctionDetailController } from "./presentation/http/auction-detail.controller";
import { ListAreaAwardPoints } from "./application/award-points";
import type { AwardPointsReader } from "./application/award-points-reader";
import { ListNationalAwardPoints } from "./application/national-award-points";
import type { NationalAwardPointsReader } from "./application/national-award-points-reader";
import { GetMyAuctionBidValues } from "./application/auction-bid-values";
import { GetMyAuctionOutcome } from "./application/auction-outcome";
import { GetMyAuctionLedger } from "./application/my-auction-ledger";
import { GetMyAuctionReplayValues, type ReplayAuctionFactReader } from "./application/my-auction-replay-values";
import { GetMyAuctionModelValues } from "./application/my-auction-model-values";
import { DrizzleNationalRuleRoundReader } from "./infrastructure/drizzle/drizzle-national-rule-round-reader";
import { MyAuctionModelValuesController } from "./presentation/http/my-auction-model-values.controller";
import type { MyAuctionLedgerReader } from "./application/my-auction-ledger-reader";
import { GetMyResultPeriods } from "./application/get-my-result-periods";
import { GetMyWinnerRanking } from "./application/get-my-winner-ranking";
import { GetMyValueMethodWins } from "./application/get-my-value-method-wins";
import { ListMyResultAuctions } from "./result-auctions/application/list-my-result-auctions";
import { DrizzleResultAuctionLabelReader } from "./result-auctions/infrastructure/drizzle/drizzle-result-auction-label-reader";
import { DrizzleSupplierPartyLabelReader } from "./infrastructure/drizzle/drizzle-supplier-party-label-reader";
import { MyResultTallyReader } from "./application/my-result-tallies";
import { DrizzleResultPeriodReader } from "./infrastructure/drizzle/drizzle-result-period-reader";
import { GetMyHome } from "./application/get-my-home";
import { DrizzleMyHomeReader } from "./infrastructure/drizzle/drizzle-my-home-reader";
import type { ReadinessReader } from "../account/application/readiness-reader";
import type { ResultSeenCursorReader } from "../account/application/result-seen-cursor-repository";
import { ListMyAreaAwards } from "./application/area-awards";
import type { AreaAwardsReader } from "./application/area-awards-reader";
import { OperatorFirmLedgerController } from "./presentation/http/operator-firm-ledger.controller";
import { AreaAnalysisController } from "./presentation/http/area-analysis.controller";
import type { BidReviewReader } from "./application/bid-review-reader";
import type { RegionPreferenceRepository } from "../account/application/region-preference-repository";
import { FindAuction } from "./application/find-auction";
import { FindAnalysisHistory } from "./application/find-analysis-history";
import { FindAnalysisDistribution } from "./application/find-analysis-distribution";
import type { AnalysisDistributionReader } from "./application/analysis-distribution-reader";
import { FindFloorLineRegions, FindFloorLines } from "./application/find-floor-lines";
import type { FloorLineReader } from "./application/floor-line-reader";
import { FloorLinesController } from "./presentation/http/floor-lines.controller";
import { AuctionItemCellsModule } from "./auction-item-cells/auction-item-cells.module";
import { ValueOrderModule } from "./value-order/value-order.module";
import { GetMyPanelNotice } from "./panel-notice/application/get-my-panel-notice";
import { DrizzleClosedNoticeReader } from "./panel-notice/infrastructure/drizzle/drizzle-closed-notice-reader";
import { PanelNoticeController } from "./panel-notice/presentation/http/panel-notice.controller";
import { ListMyPanelToday } from "./panel-today/application/list-my-panel-today";
import { PanelTodayController } from "./panel-today/presentation/http/panel-today.controller";
import { OpeningDayModule } from "./opening-day/opening-day.module";
import { AccountReplayValues } from "./shared/value-split/application/account-replay-values";
import { ReceivedValues } from "./shared/value-split/application/received-values";
import { PastValuesModule } from "./shared/value-split/past-values.module";
import { SummarizeMyBidHistory } from "./bid-history-summary/application/summarize-my-bid-history";
import { BidHistorySummaryModule } from "./bid-history-summary/bid-history-summary.module";
import { FindMyFloorBids } from "./application/find-my-floor-bids";
import { FindMyFloorRegion } from "./application/find-my-floor-region";
import type { MyFloorBidReader, MyFloorRegionReader } from "./application/my-floor-bid-reader";
import { MyFloorBidsController } from "./presentation/http/my-floor-bids.controller";
import { MyFloorRegionController } from "./presentation/http/my-floor-region.controller";
import type { AnalysisHistoryReader } from "./application/analysis-history-reader";
import { FindAnalysisTimeSeries } from "./application/find-analysis-time-series";
import type { AnalysisTimeSeriesReader } from "./application/analysis-time-series-reader";
import { ListOpenAuctions } from "./application/list-open-auctions";
import type { OpenAuctionSummaryReader } from "./application/open-auction-summary-reader";
import { SummarizeOpenAuctions } from "./application/summarize-open-auctions";
import type { EligibilityAreaReader } from "./application/eligibility-area-reader";
import { ListEligibilityAreas, PreviewRegionCoverage } from "./application/preview-region-coverage";
import { EligibilityAreaController } from "./presentation/http/eligibility-area.controller";
import type { OpenAuctionReader } from "./application/open-auction-reader";
import type { OperatorFirmReader } from "./application/operator-firm-reader";
import type { BusinessAreaReader } from "./application/business-area-reader";
import { OperatorFirmModule } from "./operator-firm.module";
import { BusinessEatObservationModule } from "./business-eat-observation.module";
import { AuctionController } from "./presentation/http/auction.controller";
import { GetMyNoticeValues } from "./notice-board/application/get-my-notice-values";
import { ListMyRecentBidAreas } from "./notice-board/application/list-my-recent-bid-areas";
import { DrizzleRecentBidAreaReader } from "./notice-board/infrastructure/drizzle/drizzle-recent-bid-area-reader";
import { ListMyEnteredAuctions } from "./notice-board/application/list-my-entered-auctions";
import { DrizzleEnteredAuctionReader } from "./notice-board/infrastructure/drizzle/drizzle-entered-auction-reader";
import { NoticeBoardController } from "./notice-board/presentation/http/notice-board.controller";
import { ListMyOrganizationBids } from "./organization-detail/application/list-my-organization-bids";
import { ListOrganizationRoundHistory } from "./organization-detail/application/list-organization-round-history";
import { ListOrganizationRounds } from "./organization-detail/application/list-organization-rounds";
import { DrizzleOrganizationOwnBidReader } from "./organization-detail/infrastructure/drizzle/drizzle-organization-own-bid-reader";
import { DrizzleOrganizationRoundHistoryReader } from "./organization-detail/infrastructure/drizzle/drizzle-organization-round-history-reader";
import { DrizzleOrganizationRoundReader } from "./organization-detail/infrastructure/drizzle/drizzle-organization-round-reader";
import { MyOrganizationBidsController } from "./organization-detail/presentation/http/my-organization-bids.controller";
import { OrganizationRoundHistoryController } from "./organization-detail/presentation/http/organization-round-history.controller";
import { OrganizationRoundsController } from "./organization-detail/presentation/http/organization-rounds.controller";
import { ListAuctionRosters } from "./auction-roster/application/list-auction-rosters";
import { DrizzleAuctionDrawReader } from "./auction-roster/infrastructure/drizzle/drizzle-auction-draw-reader";
import { DrizzleAuctionRosterBundleReader } from "./auction-roster/infrastructure/drizzle/drizzle-auction-roster-bundle-reader";
import { AuctionRostersController } from "./auction-roster/presentation/http/auction-rosters.controller";
import { FindAnalysisMonthly } from "./analysis/application/find-analysis-monthly";
import { DrizzleAnalysisMonthlyReader } from "./analysis/infrastructure/drizzle/drizzle-analysis-monthly-reader";
import { AnalysisMonthlyController } from "./analysis/presentation/http/analysis-monthly.controller";
import {
  FindAnalysisItemOptions,
  FindAnalysisOrganizationOptions,
  FindAnalysisRegionOptions,
} from "./analysis/application/find-analysis-options";
import { DrizzleAnalysisOptionReader } from "./analysis/infrastructure/drizzle/drizzle-analysis-option-reader";
import { AnalysisOptionsController } from "./analysis/presentation/http/analysis-options.controller";
import { DecideBeforeOpeningValues } from "./auction-detail/application/before-opening-values";
import { DrizzleBeforeOpeningFactReader } from "./auction-detail/infrastructure/drizzle/drizzle-before-opening-fact-reader";
import { ComputeNoticeValueRows } from "./shared/notice-value/application/notice-value-rows";
import { FindAuctionItemReading } from "./open-auctions/application/find-auction-item-reading";
import { FindAuctionRebid } from "./open-auctions/application/find-auction-rebid";
import { DrizzleAuctionItemReadingReader } from "./open-auctions/infrastructure/drizzle/drizzle-auction-item-reading-reader";
import { DrizzleAuctionRebidReader } from "./open-auctions/infrastructure/drizzle/drizzle-auction-rebid-reader";
import { MyBidObservationsController } from "./presentation/http/my-bid-observations.controller";
import { AnalysisController } from "./presentation/http/analysis.controller";
import { FindMyBidObservations } from "./application/find-my-bid-observations";
import type { OwnBidReader } from "./application/own-bid-reader";
import type { MarketRoundReader } from "./application/market-round-reader";
import type { RegisteredBusinessReader } from "../account/application/registered-business-reader";
import { ENVIRONMENT } from "../../platform/config/config.module";
import type { Environment } from "../../platform/config/environment";
import type { UnitOfWork } from "../../platform/database/unit-of-work";
import { RedactingJsonLogger } from "../../platform/logging/logging.module";
import { QuietBidDisplayLedger, type BidDisplayLedger } from "./application/bid-display-ledger";
import {
  ANALYSIS_HISTORY_READER,
  ANALYSIS_DISTRIBUTION_READER,
  ANALYSIS_TIME_SERIES_READER,
  FLOOR_LINE_READER,
  MY_FLOOR_BID_READER,
  AUCTION_READER,
  LEARNED_PICK_READER,
  REPLAY_AUCTION_FACT_READER,
  LEARNED_PICK_DESIGNATION_STORE,
  AUCTION_ROSTER_READER,
  BID_DISPLAY_LEDGER,
  BID_REVIEW_READER,
  AUCTION_LEDGER_READER,
  AREA_ANALYSIS_READER,
  ELIGIBILITY_AREA_READER,
  OPEN_AUCTION_READER,
  OPEN_AUCTION_SUMMARY_READER,
  OPERATOR_FIRM_READER,
  BUSINESS_AREA_READER,
  BID_BOARD_ARRIVAL_READER,
  BID_BOARD_FACET_READER,
  BID_BOARD_ITEM_HISTORY_READER,
  MY_AUCTION_LEDGER_READER,
  AREA_AWARDS_READER,
  AREA_MARKET_READER,
  AWARD_POINTS_READER,
  NATIONAL_AWARD_POINTS_READER,
  ORGANIZATION_DETAIL_READER,
  FIRM_DETAIL_READER,
  FIRM_SEARCH_USAGE_STORE,
  HEAD_SEARCH_READER,
  OWN_BID_READER,
  MARKET_ROUND_READER,
  SEGMENT_MARKET_READER,
  VALUE_CHECK_SCORE_READER,
  MORNING_HABIT_READER,
  READ_SNAPSHOT,
  REGION_PREFERENCE_REPOSITORY,
  REGISTERED_BUSINESS_READER,
  RESULT_SEEN_CURSOR_READER,
  READINESS_READER,
  DATABASE,
  UNIT_OF_WORK,
} from "../../platform/database/database.tokens";
import type { Database } from "../../platform/database/managed-database";
import type { Clock } from "@eatbid/domain";
import { CLOCK } from "../../platform/clock/clock.module";

/** 캐시로 감싼 명단 port의 모듈 내부 토큰이다. 내보내지 않아 다른 모듈이 캐시 여부에 기대지 못한다. */
const CACHED_AUCTION_ROSTER_READER = Symbol("CACHED_AUCTION_ROSTER_READER");

/**
 * 회차를 고정한 명단은 같은 값을 여러 사람이 반복해서 연다. 그 재사용을 use case가 아니라 port를 감싼
 * infrastructure 장식자가 맡고 모듈이 배선하는 이유는, 저장소를 실제로 읽는지가 조회 port의 성질이고
 * use case는 port 인터페이스만 알아야 해서다(ADR 0045 결정 4). provider가 하나뿐이라 이 재사용은 pod
 * 하나의 수명 동안 유지된다.
 */
const cachedAuctionRosterReaderProvider = {
  provide: CACHED_AUCTION_ROSTER_READER,
  inject: [AUCTION_ROSTER_READER, CLOCK],
  useFactory: (reader: AuctionRosterReader, clock: Clock): AuctionRosterReader =>
    new CachedAuctionRosterReader(reader, clock),
};

/** 닫힌 달 재사용으로 감싼 장부 port의 모듈 내부 토큰이다. 명단과 같은 이유로 내보내지 않는다. */
const CACHED_AUCTION_LEDGER_READER = Symbol("CACHED_AUCTION_LEDGER_READER");

/**
 * 장부는 사장님이 화면을 오가며 몇 분 안에 다시 열고(운영 12-09 10:09~10:17에 6번), 지난 달들의 명단 집계가 그때마다 디스크에서 다시
 * 읽혔다(#578 실측 cold 1.2초). 닫힌 달 몫을 활성 build 키로 재사용한다. 운영자 업체 장부는 전국 어느 업체든 열어 항목이 업체 수만큼
 * 늘고 사장님 장부를 밀어내므로 감싸지 않은 port를 그대로 쓴다.
 */
const cachedAuctionLedgerReaderProvider = {
  provide: CACHED_AUCTION_LEDGER_READER,
  inject: [AUCTION_LEDGER_READER, CLOCK],
  useFactory: (reader: AuctionLedgerReader, clock: Clock): AuctionLedgerReader => new CachedAuctionLedgerReader(reader, clock),
};

const getAuctionRosterProvider = {
  provide: GetAuctionRoster,
  inject: [CACHED_AUCTION_ROSTER_READER, DATABASE, CLOCK],
  useFactory: (reader: AuctionRosterReader, database: Database, clock: Clock) =>
    new GetAuctionRoster(reader, new DrizzleAuctionDrawReader(database), clock),
};

const findAuctionProvider = {
  provide: FindAuction,
  inject: [AUCTION_READER],
  useFactory: (reader: AuctionReader) => new FindAuction(reader),
};

// 값 재료를 읽지 못하면 200 응답 안에서 값 칸만 비므로 요청 완료 로그로는 보이지 않는다. 원인은 여기서만 남는다(#1308).
const valueReadsProvider = {
  provide: ValueReads,
  inject: [CLOCK, RedactingJsonLogger],
  useFactory: (clock: Clock, logger: RedactingJsonLogger) => new ValueReads(clock, (failure) => logger.valueReadFailure(failure), isTransientDatabaseError),
};

// 넣을 공고·공고 상세·확장이 같은 배정을 읽어야 해서 관문을 이 모듈에 하나만 둔다. 스위치를 켜면 번호표 규칙(`split-2`, ADR 0148)만 돈다. 끄면 옛 관문이
// 배정 표를 읽지 않고 업체마다의 값을 그대로 낸다. 옛 관문의 나누기(`split-1`)는 어디서도 켜지지 않는다.
const accountValueGateProvider = {
  provide: ACCOUNT_VALUE_GATE,
  inject: [UNIT_OF_WORK, ValueReads, ENVIRONMENT],
  useFactory: (transactions: UnitOfWork, reads: ValueReads, environment: Environment): AccountValueGate => environment.valueSplitEnabled
    ? new DecideTicketValues(transactions, new DrizzleTicketStore(), reads)
    : new DecideAccountValues(transactions, new DrizzleValueSplitStore(), reads, false),
};

// 내 시장 맞춤 배수는 등록 판정과 시장 조회를 한 읽기 스냅샷에서 하고, 창의 양끝을 주입된 clock으로 정한다(AGENTS 17).
// 공고 상세와 오늘 투찰이 같은 결정 하나를 쓴다.
const decideMarketPickProvider = {
  provide: DecideMarketPick,
  inject: [READ_SNAPSHOT, REGISTERED_BUSINESS_READER, MARKET_ROUND_READER, CLOCK, ValueReads],
  useFactory: (
    snapshot: UnitOfWork,
    businesses: RegisteredBusinessReader,
    marketRounds: MarketRoundReader,
    clock: Clock,
    reads: ValueReads,
  ) => new DecideMarketPick(snapshot, businesses, marketRounds, clock, reads),
};

// 아침 갱신도 등록 판정과 시장·이력 조회를 한 읽기 스냅샷에서 하고, 결정 시각을 주입된 clock으로 정한다(AGENTS 17, ADR 0067).
const decideMorningHabitPickProvider = {
  provide: DecideMorningHabitPick,
  inject: [READ_SNAPSHOT, REGISTERED_BUSINESS_READER, MORNING_HABIT_READER, CLOCK],
  useFactory: (
    snapshot: UnitOfWork,
    businesses: RegisteredBusinessReader,
    reader: MorningHabitReader,
    clock: Clock,
  ) => new DecideMorningHabitPick(snapshot, businesses, reader, clock),
};

// 장부 실패는 응답을 막지 않고 경고 로그로만 남는다. 두 화면이 같은 감싸개 하나를 쓴다.
const quietBidDisplayLedgerProvider = {
  provide: QuietBidDisplayLedger,
  inject: [BID_DISPLAY_LEDGER, RedactingJsonLogger],
  useFactory: (ledger: BidDisplayLedger, logger: RedactingJsonLogger) =>
    new QuietBidDisplayLedger(ledger, (error) => logger.sideEffectFailure("bid_display_record_failed", error)),
};

const findAuctionBidPositionProvider = {
  provide: FindAuctionBidPosition,
  inject: [AUCTION_READER, DecideMarketPick, DecideMorningHabitPick, CLOCK, QuietBidDisplayLedger, CheckAuctionAmountAccess],
  useFactory: (
    reader: AuctionReader,
    decideMarketPick: DecideMarketPick,
    decideMorningHabit: DecideMorningHabitPick,
    clock: Clock,
    ledger: QuietBidDisplayLedger,
    amountAccess: CheckAuctionAmountAccess,
  ) => new FindAuctionBidPosition(reader, decideMarketPick, decideMorningHabit, clock, ledger, amountAccess),
};

// 열린 공고의 "열림" 판정은 현재 시각의 함수라 clock을 요구한다. `Temporal.Now` 직접 호출은 금지이며
// 주입된 clock만 쓴다(AGENTS 17).
// 스냅샷의 발급 시각과 유효 기간이 현재 시각의 함수라 이 use case도 clock을 받는다(AGENTS 17).
const findAnalysisTimeSeriesProvider = {
  provide: FindAnalysisTimeSeries,
  inject: [ANALYSIS_TIME_SERIES_READER, CLOCK],
  useFactory: (reader: AnalysisTimeSeriesReader, clock: Clock) => new FindAnalysisTimeSeries(reader, clock),
};

/** 전체 이력도 기관·지역 축이 있는지 같은 port로 확인한다. 세 조회가 같은 질문에 다른 답을 내지 않게 한다. */
const findAnalysisHistoryProvider = {
  provide: FindAnalysisHistory,
  inject: [ANALYSIS_HISTORY_READER, ANALYSIS_TIME_SERIES_READER],
  useFactory: (reader: AnalysisHistoryReader, axes: AnalysisTimeSeriesReader) => new FindAnalysisHistory(reader, axes),
};

/** 분포도 기관·지역 축의 존재를 같은 port로 확인한다. */
const findAnalysisDistributionProvider = {
  provide: FindAnalysisDistribution,
  inject: [ANALYSIS_DISTRIBUTION_READER, ANALYSIS_TIME_SERIES_READER],
  useFactory: (reader: AnalysisDistributionReader, axes: AnalysisTimeSeriesReader) =>
    new FindAnalysisDistribution(reader, axes),
};

/** 하한선 자리도 지역 축의 존재를 분석과 같은 port로 확인한다. 없는 시군구를 빈 점으로 답하지 않는다. */
const findFloorLinesProvider = {
  provide: FindFloorLines,
  inject: [FLOOR_LINE_READER, ANALYSIS_TIME_SERIES_READER],
  useFactory: (reader: FloorLineReader, axes: AnalysisTimeSeriesReader) => new FindFloorLines(reader, axes),
};

const findFloorLineRegionsProvider = {
  provide: FindFloorLineRegions,
  inject: [FLOOR_LINE_READER],
  useFactory: (reader: FloorLineReader) => new FindFloorLineRegions(reader),
};

/** 하한선 자리의 내 투찰은 복기처럼 등록 사업자 목록과 투찰을 한 스냅샷에서 읽는다. 지역 존재는 분석과 같은 port로 확인한다. */
const findMyFloorBidsProvider = {
  provide: FindMyFloorBids,
  inject: [READ_SNAPSHOT, REGISTERED_BUSINESS_READER, MY_FLOOR_BID_READER, FLOOR_LINE_READER, ANALYSIS_TIME_SERIES_READER],
  useFactory: (
    snapshot: UnitOfWork,
    businesses: RegisteredBusinessReader,
    reader: MyFloorBidReader,
    labels: FloorLineReader,
    axes: AnalysisTimeSeriesReader,
  ) => new FindMyFloorBids(snapshot, businesses, reader, labels, axes),
};

/** 같은 adapter가 지역 세기도 맡는다(같은 회차 술어). 등록 사업자와 투찰을 한 스냅샷에서 읽는다. */
const findMyFloorRegionProvider = {
  provide: FindMyFloorRegion,
  inject: [READ_SNAPSHOT, REGISTERED_BUSINESS_READER, MY_FLOOR_BID_READER],
  useFactory: (snapshot: UnitOfWork, businesses: RegisteredBusinessReader, reader: MyFloorRegionReader) =>
    new FindMyFloorRegion(snapshot, businesses, reader),
};

const listEligibilityAreasProvider = {
  provide: ListEligibilityAreas,
  inject: [ELIGIBILITY_AREA_READER],
  useFactory: (reader: EligibilityAreaReader) => new ListEligibilityAreas(reader),
};

// 미리보기의 "오늘"과 "지난 90일"은 둘 다 현재 시각의 함수라 창의 양끝을 use case가 주입된 clock으로
// 확정한다. SQL에서 `now()`를 부르면 세 숫자가 서로 다른 순간을 본다(AGENTS 17).
const previewRegionCoverageProvider = {
  provide: PreviewRegionCoverage,
  inject: [ELIGIBILITY_AREA_READER, CLOCK],
  useFactory: (reader: EligibilityAreaReader, clock: Clock) => new PreviewRegionCoverage(reader, clock),
};

// 학습 맞춤은 학습 지정·등록·번호 연결을 한 읽기 스냅샷에서 보고(ADR 0089 결정 3·4), 물러설 값은 공고 상세·오늘 투찰과 같은 맞춤 결정으로 고른다(ADR 0076).
// 값 모델 목록(ADR 0124)은 이번 달 선정(업체 성적)과 V6 값을 같은 업체 결정에 실어 화면마다 같은 재료를 쓴다.
const decideFirmValueModelsProvider = {
  provide: DecideFirmValueModels,
  inject: [READ_SNAPSHOT, VALUE_CHECK_SCORE_READER, SEGMENT_MARKET_READER, CLOCK, ValueReads],
  useFactory: (snapshot: UnitOfWork, scores: ValueCheckScoreReader, segments: SegmentMarketReader, clock: Clock, reads: ValueReads) =>
    new DecideFirmValueModels(new DecideValueModelSelection(scores, clock), new DecideSegmentPick(snapshot, segments, clock), reads),
};

// 서버가 뜰 때 이번 달 V6 전국 참여 수 집계를 뒤에서 미리 읽는다(ADR 0124). 배포마다 첫 넣을 공고 요청이 기다리지 않게 하려는 것이다.
const warmSegmentParticipationProvider = {
  provide: WarmSegmentParticipation,
  inject: [READ_SNAPSHOT, SEGMENT_MARKET_READER, CLOCK],
  useFactory: (snapshot: UnitOfWork, segments: SegmentMarketReader, clock: Clock) => new WarmSegmentParticipation(snapshot, segments, clock),
};

// 나눈 지난 값은 process 안에만 보관한다. 서버가 뜰 때 값을 나누는 계정들을 미리 읽는다(ADR 0142 결정 12).
const warmPastSplitsProvider = {
  provide: WarmPastSplits,
  inject: [READ_SNAPSHOT, MyResultTallyReader, CLOCK, RedactingJsonLogger, ENVIRONMENT],
  useFactory: (snapshot: UnitOfWork, tallies: MyResultTallyReader, clock: Clock, logger: RedactingJsonLogger, environment: Environment) =>
    new WarmPastSplits(
      snapshot, environment.valueSplitEnabled ? new DrizzleSplitWorkspaceReader() : null, tallies, clock,
      (error) => logger.sideEffectFailure("past_split_warm_failed", error),
    ),
};

const decideLearnedPickProvider = {
  provide: DecideLearnedPick,
  inject: [
    READ_SNAPSHOT, REGISTERED_BUSINESS_READER, LEARNED_PICK_DESIGNATION_STORE, LEARNED_PICK_READER, DecideMarketPick, ValueReads,
    DecideFirmValueModels,
  ],
  useFactory: (
    snapshot: UnitOfWork,
    businesses: RegisteredBusinessReader,
    designations: LearnedPickDesignationStore,
    reader: LearnedPickFirmsReader,
    decideMarketPick: DecideMarketPick,
    reads: ValueReads,
    decideModels: DecideFirmValueModels,
  ) => new DecideLearnedPick(snapshot, new AccountLearnedFirmReader(businesses, designations), reader, decideMarketPick, reads, decideModels),
};

// 오늘 투찰은 관심 지역을 query가 아니라 저장소에서 읽고(조합 건수와 같은 이유), 맞춤 배수는 공고 상세와 같은 결정 하나를 쓴다.
// 운영자 둘러보기(#251)는 업체 port로 지역만 정하고 나머지는 같은 port를 쓴다.
const getMyBidBoardProvider = {
  provide: GetMyBidBoard,
  inject: [
    OPEN_AUCTION_READER, REGION_PREFERENCE_REPOSITORY, DecideMarketPick, DecideMorningHabitPick, CLOCK, QuietBidDisplayLedger,
    OPERATOR_FIRM_READER, DecideLearnedPick, CheckAuctionAmountAccess, BUSINESS_AREA_READER, BID_BOARD_ITEM_HISTORY_READER,
    ACCOUNT_VALUE_GATE,
  ],
  useFactory: (
    reader: OpenAuctionReader,
    regions: RegionPreferenceRepository,
    decideMarketPick: DecideMarketPick,
    decideMorningHabit: DecideMorningHabitPick,
    clock: Clock,
    ledger: QuietBidDisplayLedger,
    firms: OperatorFirmReader,
    decideLearnedPick: DecideLearnedPick,
    amountAccess: CheckAuctionAmountAccess,
    businessAreas: BusinessAreaReader,
    itemHistory: BidBoardItemHistoryReader,
    accountValues: AccountValueGate,
  ) => new GetMyBidBoard(
    reader, regions, decideMarketPick, decideMorningHabit, clock, ledger, firms, decideLearnedPick, amountAccess, businessAreas, itemHistory,
    accountValues,
  ),
};

// 넣을 공고 조건 건수와 바뀐 줄은 목록과 같은 사업장 지역·소유 확인을 쓰고, 세기·anti-join만 각자 reader에 둔다(#919).
const getMyBidBoardFacetsProvider = {
  provide: GetMyBidBoardFacets,
  inject: [BID_BOARD_FACET_READER, BUSINESS_AREA_READER, CLOCK],
  useFactory: (reader: BidBoardFacetReader, businessAreas: BusinessAreaReader, clock: Clock) =>
    new GetMyBidBoardFacets(reader, businessAreas, clock),
};

const listMyBidBoardArrivalsProvider = {
  provide: ListMyBidBoardArrivals,
  inject: [BID_BOARD_ARRIVAL_READER, BUSINESS_AREA_READER, CLOCK],
  useFactory: (reader: BidBoardArrivalReader, businessAreas: BusinessAreaReader, clock: Clock) =>
    new ListMyBidBoardArrivals(reader, businessAreas, clock),
};

// 확장 사이드 패널의 사업장 하나·공고 하나 값이다(#270). 오늘 투찰의 학습 칸과 같은 결정·같은 장부를 쓴다.
const getBusinessBidValueProvider = {
  provide: GetBusinessBidValue,
  inject: [
    READ_SNAPSHOT, REGISTERED_BUSINESS_READER, OPEN_AUCTION_READER, DecideLearnedPick, CLOCK, QuietBidDisplayLedger,
    CheckAuctionAmountAccess, ACCOUNT_VALUE_GATE,
  ],
  useFactory: (
    snapshot: UnitOfWork,
    businesses: RegisteredBusinessReader,
    reader: OpenAuctionReader,
    decideLearnedPick: DecideLearnedPick,
    clock: Clock,
    ledger: QuietBidDisplayLedger,
    amountAccess: CheckAuctionAmountAccess,
    accountValues: AccountValueGate,
  ) => new GetBusinessBidValue(snapshot, businesses, reader, decideLearnedPick, clock, ledger, amountAccess, accountValues),
};

// 복기는 오늘 투찰과 같은 맞춤 결정을 그 달 기준으로 돌린다. 달 목록·회차·장부는 한 스냅샷에서 읽는다.
const getMyBidReviewProvider = {
  provide: GetMyBidReview,
  inject: [READ_SNAPSHOT, REGISTERED_BUSINESS_READER, BID_REVIEW_READER, DecideMarketPick, DecideMorningHabitPick, CLOCK],
  useFactory: (
    snapshot: UnitOfWork,
    businesses: RegisteredBusinessReader,
    reader: BidReviewReader,
    decideMarketPick: DecideMarketPick,
    decideMorningHabit: DecideMorningHabitPick,
    clock: Clock,
  ) => new GetMyBidReview(snapshot, businesses, reader, decideMarketPick, decideMorningHabit, clock),
};

// 공고 장부는 등록 사업장 판정·개찰 사실·이용권 기간을 한 스냅샷에서 읽고, 학습 값은 오늘 투찰과 같은 값 reader로 읽는다(#307, #827).
const getAuctionLedgerProvider = {
  provide: GetAuctionLedger,
  inject: [READ_SNAPSHOT, REGISTERED_BUSINESS_READER, CACHED_AUCTION_LEDGER_READER, LEARNED_PICK_READER, CLOCK, AccountReplayValues],
  useFactory: (
    snapshot: UnitOfWork,
    businesses: RegisteredBusinessReader,
    reader: AuctionLedgerReader,
    learned: LearnedPickReader,
    clock: Clock,
    replay: AccountReplayValues,
  ) => new GetAuctionLedger(snapshot, businesses, reader, learned, clock, replay),
};

// 결과 화면의 계정 단위 장부와 내 지역 다른 공고다(#924). 이용권 기간·활성 회차 요약 build는 캐시 없는 장부 reader로 같은 스냅샷에서 읽는다.
const getMyAuctionLedgerProvider = {
  provide: GetMyAuctionLedger,
  inject: [READ_SNAPSHOT, REGISTERED_BUSINESS_READER, AUCTION_LEDGER_READER, MY_AUCTION_LEDGER_READER, LEARNED_PICK_READER, CLOCK, AccountReplayValues],
  useFactory: (
    snapshot: UnitOfWork,
    businesses: RegisteredBusinessReader,
    ledger: AuctionLedgerReader,
    reader: MyAuctionLedgerReader,
    learned: LearnedPickReader,
    clock: Clock,
    replay: AccountReplayValues,
  ) => new GetMyAuctionLedger(snapshot, businesses, ledger, reader, learned, clock, replay),
};

// 공고 상세 eatbid 줄은 기준 사업장 소유 판정과 회차 사실을 한 스냅샷에서 읽고, 값은 장부와 같은 지난 값 계산으로 읽는다(ADR 0129 결정 3, #1175).
const getMyAuctionReplayValuesProvider = {
  provide: GetMyAuctionReplayValues,
  inject: [READ_SNAPSHOT, REGISTERED_BUSINESS_READER, REPLAY_AUCTION_FACT_READER, AccountReplayValues, CLOCK],
  useFactory: (
    snapshot: UnitOfWork,
    businesses: RegisteredBusinessReader,
    facts: ReplayAuctionFactReader,
    replay: AccountReplayValues,
    clock: Clock,
  ) => new GetMyAuctionReplayValues(snapshot, businesses, facts, replay, clock),
};

// 공고 상세의 방식별 지난 값은 위와 같은 소유 판정·회차 사실·재생 reader로 읽고, 전국 규칙 재료는 같은 스냅샷 handle만 받는 reader라
// 공용 DB 모듈에 토큰을 두지 않고 여기서 만든다(#1197).
const getMyAuctionModelValuesProvider = {
  provide: GetMyAuctionModelValues,
  inject: [READ_SNAPSHOT, REGISTERED_BUSINESS_READER, REPLAY_AUCTION_FACT_READER, AccountReplayValues, CLOCK],
  useFactory: (
    snapshot: UnitOfWork,
    businesses: RegisteredBusinessReader,
    facts: ReplayAuctionFactReader,
    replay: AccountReplayValues,
    clock: Clock,
  ) => new GetMyAuctionModelValues(snapshot, businesses, facts, new DrizzleNationalRuleRoundReader(), replay, clock),
};

// 결과 기간 셈은 결과 장부와 같은 줄 규칙·같은 재생 값 reader로 읽는다(#1174). 회차 사실 reader는 스냅샷 handle만 받으므로 공용 DB 모듈에
// 토큰을 두지 않고 여기서 만든다. 홈 집계(#1178)도 이 provider를 쓴다.
const myResultTallyReaderProvider = {
  provide: MyResultTallyReader,
  inject: [REGISTERED_BUSINESS_READER, AUCTION_LEDGER_READER, MY_AUCTION_LEDGER_READER, AccountReplayValues],
  useFactory: (businesses: RegisteredBusinessReader, ledger: AuctionLedgerReader, rows: MyAuctionLedgerReader, replay: AccountReplayValues) =>
    new MyResultTallyReader(businesses, ledger, rows, new DrizzleResultPeriodReader(), replay),
};

const getMyResultPeriodsProvider = {
  provide: GetMyResultPeriods,
  inject: [READ_SNAPSHOT, MyResultTallyReader, MY_AUCTION_LEDGER_READER, CLOCK],
  useFactory: (snapshot: UnitOfWork, tallies: MyResultTallyReader, rows: MyAuctionLedgerReader, clock: Clock) => new GetMyResultPeriods(snapshot, tallies, rows, clock),
};

// 낙찰 업체 순위는 결과 기간 집계와 같은 셈 읽기로 공고를 고르고, 이름과 고른 업체의 공고는 같은 스냅샷 토큰으로 읽는다(#1242). 라벨
// reader는 스냅샷 handle만 받으므로 여기서 만든다.
const getMyWinnerRankingProvider = {
  provide: GetMyWinnerRanking,
  inject: [READ_SNAPSHOT, MyResultTallyReader, REGISTERED_BUSINESS_READER, MY_AUCTION_LEDGER_READER, CLOCK],
  useFactory: (snapshot: UnitOfWork, tallies: MyResultTallyReader, businesses: RegisteredBusinessReader, ledgerRows: MyAuctionLedgerReader, clock: Clock) =>
    new GetMyWinnerRanking(snapshot, tallies, businesses, ledgerRows, new DrizzleSupplierPartyLabelReader(), clock),
};

// 값 방식 집계는 결과 기간 집계와 같은 셈 읽기로 공고와 방식별 값을 고르고, 놓친 공고는 장부 읽기로 편다(#1241).
const getMyValueMethodWinsProvider = {
  provide: GetMyValueMethodWins,
  inject: [READ_SNAPSHOT, MyResultTallyReader, MY_AUCTION_LEDGER_READER, CLOCK],
  useFactory: (snapshot: UnitOfWork, tallies: MyResultTallyReader, ledgerRows: MyAuctionLedgerReader, clock: Clock) =>
    new GetMyValueMethodWins(snapshot, tallies, ledgerRows, clock),
};

// 결과 공고 목록(#1244)은 기간 셈 칸과 장부 읽기를 함께 쓴다. 기간 셈 읽기가 이 모듈에만 등록돼 있어 `result-auctions` 폴더는 아직 자기 모듈을
// 두지 않고 여기서 잇는다(ADR 0131 결정 5, 옮기는 중 폴더). `shared/result-tally`가 생기면 그 폴더의 모듈로 옮긴다. 찾기의 이름 reader는 이
// 기능만 쓰고 스냅샷 handle만 받으므로 토큰 없이 여기서 만든다(ADR 0131 결정 3).
const listMyResultAuctionsProvider = {
  provide: ListMyResultAuctions,
  inject: [READ_SNAPSHOT, MyResultTallyReader, MY_AUCTION_LEDGER_READER, CLOCK],
  useFactory: (snapshot: UnitOfWork, tallies: MyResultTallyReader, ledgerRows: MyAuctionLedgerReader, clock: Clock) =>
    new ListMyResultAuctions(snapshot, tallies, ledgerRows, new DrizzleResultAuctionLabelReader(), clock),
};

// 홈 집계는 숫자를 결과 기간 셈 읽기로, 줄을 홈 줄 reader와 장부 확장 관측 읽기로 받고, '확인함'
// 커서는 읽기 토큰만 받는다(ADR 0129 결정 1·2, #1178). 확장 연결은 `내 계정` 준비 상태와 같은 읽기다(#1240). 홈 줄 reader는 스냅샷 handle만 받으므로 기간 셈 reader처럼 여기서 만든다.
const getMyHomeProvider = {
  provide: GetMyHome,
  inject: [
    READ_SNAPSHOT, MyResultTallyReader, REGISTERED_BUSINESS_READER, AUCTION_LEDGER_READER, MY_AUCTION_LEDGER_READER, AccountReplayValues,
    RESULT_SEEN_CURSOR_READER, READINESS_READER, CLOCK,
  ],
  useFactory: (
    snapshot: UnitOfWork,
    tallies: MyResultTallyReader,
    businesses: RegisteredBusinessReader,
    ledger: AuctionLedgerReader,
    ledgerRows: MyAuctionLedgerReader,
    replay: AccountReplayValues,
    cursors: ResultSeenCursorReader,
    readiness: ReadinessReader,
    clock: Clock,
  ) => new GetMyHome(snapshot, tallies, businesses, ledger, new DrizzleMyHomeReader(), ledgerRows, replay, cursors, readiness, clock),
};

const listMyAreaAwardsProvider = {
  provide: ListMyAreaAwards,
  inject: [READ_SNAPSHOT, REGISTERED_BUSINESS_READER, BUSINESS_AREA_READER, AUCTION_LEDGER_READER, AREA_AWARDS_READER, CLOCK],
  useFactory: (
    snapshot: UnitOfWork,
    businesses: RegisteredBusinessReader,
    businessAreas: BusinessAreaReader,
    ledger: AuctionLedgerReader,
    reader: AreaAwardsReader,
    clock: Clock,
  ) => new ListMyAreaAwards(snapshot, businesses, businessAreas, ledger, reader, clock),
};

// 지역 낙찰 점은 활성 지역 mart build 하나를 고정해 점과 조건 칸 건수를 같은 build에서 센다(#931).
const listAreaAwardPointsProvider = {
  provide: ListAreaAwardPoints,
  inject: [AWARD_POINTS_READER],
  useFactory: (reader: AwardPointsReader) => new ListAreaAwardPoints(reader),
};

// 전국 낙찰 옅은 점은 같은 지역 mart build 하나에서 점 표본·품목 칸 건수·달별 가운데를 한 문장으로 읽는다(#1044).
const listNationalAwardPointsProvider = {
  provide: ListNationalAwardPoints,
  inject: [NATIONAL_AWARD_POINTS_READER],
  useFactory: (reader: NationalAwardPointsReader) => new ListNationalAwardPoints(reader),
};

// 심화 분석 지역 숫자는 활성 참가제한지역 mart build 하나에서 읽고 50건 판정을 한 곳에서 붙인다(#926).
const areaMarketProvider = {
  provide: AreaMarket,
  inject: [AREA_MARKET_READER, CLOCK],
  useFactory: (reader: AreaMarketReader, clock: Clock) => new AreaMarket(reader, clock),
};

// 내 지역은 넣을 공고·결과와 같은 사업장 지역 규칙으로 정한다(#926).
const myAreaMarketProvider = {
  provide: MyAreaMarket,
  inject: [READ_SNAPSHOT, REGISTERED_BUSINESS_READER, BUSINESS_AREA_READER, AREA_MARKET_READER, CLOCK],
  useFactory: (
    snapshot: UnitOfWork,
    businesses: RegisteredBusinessReader,
    businessAreas: BusinessAreaReader,
    reader: AreaMarketReader,
    clock: Clock,
  ) => new MyAreaMarket(snapshot, businesses, businessAreas, reader, clock),
};

// 학교 상세의 공개 사실 칸이다(#933). 머리·요약·자주 넣는 업체는 기관 장부와 같은 "지난 12달" 창, 지난 낙찰 점은 지역 점과 같은 규칙이다.
const getOrganizationDetailProvider = {
  provide: GetOrganizationDetail,
  inject: [ORGANIZATION_DETAIL_READER, CLOCK],
  useFactory: (reader: OrganizationDetailReader, clock: Clock) => new GetOrganizationDetail(reader, clock),
};

// 업체 상세·업체 찾기다(#936). 이용권 판정은 금액 경로와 같은 계정 이용권 하나이고, 검색 하루 한도는 계약 상수다(ADR 0099 결정 6).
const getFirmDetailProvider = {
  provide: GetFirmDetail,
  inject: [FIRM_DETAIL_READER, CheckAuctionAmountAccess, CLOCK],
  useFactory: (reader: FirmDetailReader, pass: CheckAuctionAmountAccess, clock: Clock) => new GetFirmDetail(reader, pass, clock),
};

const searchFirmsProvider = {
  provide: SearchFirms,
  inject: [FIRM_DETAIL_READER, FIRM_SEARCH_USAGE_STORE, CheckAuctionAmountAccess, CLOCK],
  useFactory: (reader: FirmDetailReader, usage: FirmSearchUsageStore, pass: CheckAuctionAmountAccess, clock: Clock) =>
    new SearchFirms(reader, usage, pass, clock, FIRM_SEARCH_DAILY_LIMIT),
};

// 머리 찾기다(#938). 기관 목록은 활성 회차 요약 build마다 한 번 만들어 이 provider 하나가 pod 안에서 나눠 쓴다(ADR 0113 결정 3).
const searchHeadProvider = {
  provide: SearchHead,
  inject: [ELIGIBILITY_AREA_READER, HEAD_SEARCH_READER, CLOCK],
  useFactory: (areas: EligibilityAreaReader, reader: HeadSearchReader, clock: Clock) =>
    new SearchHead(areas, new BuildScopedOrganizationDirectory(reader), reader, clock),
};

const listOrganizationAwardPointsProvider = {
  provide: ListOrganizationAwardPoints,
  inject: [AWARD_POINTS_READER],
  useFactory: (reader: AwardPointsReader) => new ListOrganizationAwardPoints(reader),
};

// 학교 상세 내 성적은 기관 장부를 사업장마다 센다 — 같은 화면의 지난 공고 표와 같은 판정이다(#933).
const getMyOrganizationRecordProvider = {
  provide: GetMyOrganizationRecord,
  inject: [GetAuctionLedger],
  useFactory: (ledger: GetAuctionLedger) => new GetMyOrganizationRecord(ledger),
};

// 공고 상세 값 칸은 넣을 공고와 같은 칸 조립·같은 장부를 쓴다 — 두 화면이 같은 공고에 다른 값을 보이지 않게(#931).
const getMyAuctionBidValuesProvider = {
  provide: GetMyAuctionBidValues,
  inject: [
    OPEN_AUCTION_READER, DecideLearnedPick, CheckAuctionAmountAccess, BUSINESS_AREA_READER, BID_BOARD_ITEM_HISTORY_READER,
    QuietBidDisplayLedger, CLOCK, ACCOUNT_VALUE_GATE,
  ],
  useFactory: (
    reader: OpenAuctionReader,
    decideLearnedPick: DecideLearnedPick,
    amountAccess: CheckAuctionAmountAccess,
    businessAreas: BusinessAreaReader,
    itemHistory: BidBoardItemHistoryReader,
    ledger: QuietBidDisplayLedger,
    clock: Clock,
    accountValues: AccountValueGate,
  ) => new GetMyAuctionBidValues(reader, decideLearnedPick, amountAccess, businessAreas, itemHistory, ledger, clock, accountValues),
};

// 넣을 공고 보이는 쪽 값은 확장과 같은 값 고르기·같은 장부를 쓰고 지역으로 막지 않는다(#1246 E4). 기능 폴더 `notice-board/`는 아직
// 모듈 없이 들어오는 중이라 값 고르기 provider가 있는 이 모듈에 둔다(ADR 0131).
const getMyNoticeValuesProvider = {
  provide: GetMyNoticeValues,
  inject: [
    OPEN_AUCTION_READER, DecideLearnedPick, CheckAuctionAmountAccess, BID_BOARD_ITEM_HISTORY_READER, QuietBidDisplayLedger, CLOCK,
    ACCOUNT_VALUE_GATE,
  ],
  useFactory: (
    reader: OpenAuctionReader,
    decideLearnedPick: DecideLearnedPick,
    amountAccess: CheckAuctionAmountAccess,
    itemHistory: BidBoardItemHistoryReader,
    ledger: QuietBidDisplayLedger,
    clock: Clock,
    accountValues: AccountValueGate,
  ) => new GetMyNoticeValues(reader, decideLearnedPick, amountAccess, itemHistory, ledger, clock, accountValues),
};

// 공고 상세의 학교 회차와 여러 공고 명단이다(#1245). 두 기능 폴더(`organization-detail/`·`auction-roster/`)는 아직 옛 자리 파일과 함께 옮기는
// 중이라 이 모듈에 둔다(ADR 0131 결정 5). adapter는 여기서 만든다 — platform이 모듈 adapter를 만들지 않는다(ADR 0131 결정 2).
const listOrganizationRoundsProvider = {
  provide: ListOrganizationRounds,
  inject: [DATABASE, CLOCK],
  useFactory: (database: Database, clock: Clock) => new ListOrganizationRounds(new DrizzleOrganizationRoundReader(database), clock),
};

// 펼친 지난 낙찰의 전체 기간과 그 학교에 넣은 내 값이다(#1612).
const listOrganizationRoundHistoryProvider = {
  provide: ListOrganizationRoundHistory,
  inject: [DATABASE, CLOCK],
  useFactory: (database: Database, clock: Clock) => new ListOrganizationRoundHistory(new DrizzleOrganizationRoundHistoryReader(database), clock),
};

const listMyOrganizationBidsProvider = {
  provide: ListMyOrganizationBids,
  inject: [READ_SNAPSHOT, REGISTERED_BUSINESS_READER, CLOCK],
  useFactory: (snapshot: UnitOfWork, businesses: RegisteredBusinessReader, clock: Clock) =>
    new ListMyOrganizationBids(snapshot, businesses, new DrizzleOrganizationOwnBidReader(), clock),
};

const listAuctionRostersProvider = {
  provide: ListAuctionRosters,
  inject: [DATABASE, CLOCK],
  useFactory: (database: Database, clock: Clock) => new ListAuctionRosters(new DrizzleAuctionRosterBundleReader(database), clock),
};

// 분석 달마다 값이다(#1245). `analysis/` 기능 폴더는 옛 자리의 분석 조회 넷과 함께 옮기는 중이라 이 모듈에 둔다(ADR 0131 결정 5).
// 기관·지역 축의 존재는 다른 분석 조회와 같은 시간축 port로 확인한다 — 같은 질문에 두 곳이 다른 답을 내지 않게 한다.
const findAnalysisMonthlyProvider = {
  provide: FindAnalysisMonthly,
  inject: [DATABASE, ANALYSIS_TIME_SERIES_READER],
  useFactory: (database: Database, axes: AnalysisTimeSeriesReader) =>
    new FindAnalysisMonthly(new DrizzleAnalysisMonthlyReader(database), axes),
};

// 분석 조건 막대의 판 셋이다(#1011). 판마다 조회를 나눠 한 판을 열 때 다른 판의 건수를 세지 않는다. 기관·지역 축의 존재는 다른
// 분석 조회와 같은 시간축 port로 확인한다 — 같은 질문에 두 곳이 다른 답을 내지 않게 한다.
const findAnalysisRegionOptionsProvider = {
  provide: FindAnalysisRegionOptions,
  inject: [DATABASE, ANALYSIS_TIME_SERIES_READER],
  useFactory: (database: Database, axes: AnalysisTimeSeriesReader) =>
    new FindAnalysisRegionOptions(new DrizzleAnalysisOptionReader(database), axes),
};

const findAnalysisItemOptionsProvider = {
  provide: FindAnalysisItemOptions,
  inject: [DATABASE, ANALYSIS_TIME_SERIES_READER],
  useFactory: (database: Database, axes: AnalysisTimeSeriesReader) =>
    new FindAnalysisItemOptions(new DrizzleAnalysisOptionReader(database), axes),
};

const findAnalysisOrganizationOptionsProvider = {
  provide: FindAnalysisOrganizationOptions,
  inject: [DATABASE, ANALYSIS_TIME_SERIES_READER],
  useFactory: (database: Database, axes: AnalysisTimeSeriesReader) =>
    new FindAnalysisOrganizationOptions(new DrizzleAnalysisOptionReader(database), axes),
};

const listMyRecentBidAreasProvider = {
  provide: ListMyRecentBidAreas,
  inject: [READ_SNAPSHOT, REGISTERED_BUSINESS_READER, CLOCK],
  useFactory: (snapshot: UnitOfWork, businesses: RegisteredBusinessReader, clock: Clock) =>
    new ListMyRecentBidAreas(snapshot, businesses, new DrizzleRecentBidAreaReader(), clock),
};

const listMyEnteredAuctionsProvider = {
  provide: ListMyEnteredAuctions,
  inject: [READ_SNAPSHOT, REGISTERED_BUSINESS_READER, CLOCK],
  useFactory: (snapshot: UnitOfWork, businesses: RegisteredBusinessReader, clock: Clock) =>
    new ListMyEnteredAuctions(snapshot, businesses, new DrizzleEnteredAuctionReader(), clock),
};

// 공고 상세 결과 칸은 결과 화면 장부와 같은 회차 사실·같은 결과 말을 읽는다. 순위만 명단(캐시)에서 더한다(#931).
const getMyAuctionOutcomeProvider = {
  provide: GetMyAuctionOutcome,
  inject: [
    READ_SNAPSHOT, REGISTERED_BUSINESS_READER, AUCTION_READER, AUCTION_LEDGER_READER, MY_AUCTION_LEDGER_READER,
    CACHED_AUCTION_ROSTER_READER, LEARNED_PICK_READER, CLOCK, DecideBeforeOpeningValues, ReceivedValues,
  ],
  useFactory: (
    snapshot: UnitOfWork,
    businesses: RegisteredBusinessReader,
    auctions: AuctionReader,
    ledger: AuctionLedgerReader,
    myLedger: MyAuctionLedgerReader,
    roster: AuctionRosterReader,
    learned: LearnedPickReader,
    clock: Clock,
    beforeOpening: DecideBeforeOpeningValues,
    received: ReceivedValues,
  ) => new GetMyAuctionOutcome(snapshot, businesses, auctions, ledger, myLedger, roster, learned, clock, beforeOpening, received),
};

// 공고 상세 머리의 재공고다(#1245 D7). `open-auctions/` 기능 폴더는 옛 자리 공고 조회와 함께 옮기는 중이라 이 모듈에 둔다(ADR 0131 결정 5).
const findAuctionRebidProvider = {
  provide: FindAuctionRebid,
  inject: [DATABASE],
  useFactory: (database: Database) => new FindAuctionRebid(new DrizzleAuctionRebidReader(database)),
};

// 공고 하나의 읽어 낸 품목이다(ADR 0138). 재공고와 같은 이유로 이 모듈에 둔다.
const findAuctionItemReadingProvider = {
  provide: FindAuctionItemReading,
  inject: [DATABASE],
  useFactory: (database: Database) => new FindAuctionItemReading(new DrizzleAuctionItemReadingReader(database)),
};

// 공고 상세 개찰 전 칸이다(#1245). `auction-detail/` 기능 폴더는 옛 자리 결과 use case와 함께 옮기는 중이라 이 모듈에 둔다(ADR 0131 결정 5).
// 마감 전 값은 넣을 공고 보이는 쪽 값과 같은 계산(`ComputeNoticeValueRows`)·같은 화면 장부를 쓴다. adapter는 여기서 만든다(ADR 0131 결정 2).
const decideBeforeOpeningValuesProvider = {
  provide: DecideBeforeOpeningValues,
  inject: [
    DATABASE, OPEN_AUCTION_READER, DecideLearnedPick, CheckAuctionAmountAccess, BID_BOARD_ITEM_HISTORY_READER, QuietBidDisplayLedger,
    ACCOUNT_VALUE_GATE,
  ],
  useFactory: (
    database: Database,
    reader: OpenAuctionReader,
    decideLearnedPick: DecideLearnedPick,
    amountAccess: CheckAuctionAmountAccess,
    itemHistory: BidBoardItemHistoryReader,
    ledger: QuietBidDisplayLedger,
    accountValues: AccountValueGate,
  ) => new DecideBeforeOpeningValues(
    reader,
    new ComputeNoticeValueRows(decideLearnedPick, amountAccess, itemHistory, accountValues),
    new DrizzleBeforeOpeningFactReader(database),
    ledger,
    accountValues.enabled,
  ),
};

// 확장 패널의 공고 기록이다(#1389). 결과·명단·다시 계산한 값·개찰 전 값을 사이트와 같은 provider에 묻는데 넷 모두 이 모듈에만 있어, `panel-notice/`에 자기
// 모듈을 두지 않고 여기서 잇는다(ADR 0131 결정 5). 넷이 `shared` 모듈로 옮겨 가면 그 폴더의 모듈로 옮긴다.
const getMyPanelNoticeProvider = {
  provide: GetMyPanelNotice,
  inject: [
    READ_SNAPSHOT, REGISTERED_BUSINESS_READER, CheckAuctionAmountAccess, OPEN_AUCTION_READER, AUCTION_READER, AUCTION_LEDGER_READER,
    GetMyAuctionOutcome, GetAuctionRoster, GetMyAuctionReplayValues, DecideBeforeOpeningValues, CLOCK, ENVIRONMENT,
    DATABASE, GetMyResultPeriods,
  ],
  useFactory: (
    snapshot: UnitOfWork,
    businesses: RegisteredBusinessReader,
    access: CheckAuctionAmountAccess,
    openAuctions: OpenAuctionReader,
    auctions: AuctionReader,
    ledger: AuctionLedgerReader,
    outcome: GetMyAuctionOutcome,
    roster: GetAuctionRoster,
    replay: GetMyAuctionReplayValues,
    given: DecideBeforeOpeningValues,
    clock: Clock,
    environment: Environment,
    database: Database,
    periods: GetMyResultPeriods,
  ) => new GetMyPanelNotice({
    snapshot, businesses, access, openAuctions, auctions, ledger, outcome, roster, replay, given, clock,
    splitsValues: environment.valueSplitEnabled,
    closedNotices: new DrizzleClosedNoticeReader(),
    entered: new DrizzleBeforeOpeningFactReader(database),
    periods,
  }),
};

// 확장 패널의 오늘 넣을 공고다(#1556). 넣은 공고와 열린 공고 목록이 이 모듈에만 있어 위 패널 공고 기록과 같은 까닭으로 여기서 잇는다.
const listMyPanelTodayProvider = {
  provide: ListMyPanelToday,
  inject: [SummarizeMyBidHistory, ListMyEnteredAuctions, ELIGIBILITY_AREA_READER, ListOpenAuctions, CLOCK],
  useFactory: (
    history: SummarizeMyBidHistory,
    entered: ListMyEnteredAuctions,
    areas: EligibilityAreaReader,
    notices: ListOpenAuctions,
    clock: Clock,
  ) => new ListMyPanelToday({ history, entered, areas, notices, clock }),
};

// 운영자 업체 장부는 사장님 장부와 같은 개찰 사실·값 reader를 읽고, 학습 값이 없는 공고는 그 달 기준 계산식 값으로 채운다(#403).
const getOperatorFirmLedgerProvider = {
  provide: GetOperatorFirmLedger,
  inject: [READ_SNAPSHOT, OPERATOR_FIRM_READER, AUCTION_LEDGER_READER, LEARNED_PICK_READER, DecideMarketPick, CLOCK],
  useFactory: (
    snapshot: UnitOfWork,
    firms: OperatorFirmReader,
    reader: AuctionLedgerReader,
    learned: LearnedPickReader,
    decideMarketPick: DecideMarketPick,
    clock: Clock,
  ) => new GetOperatorFirmLedger(snapshot, firms, reader, learned, decideMarketPick, clock),
};

// 심화 분석은 등록 사업장 판정·활성 요약 build·지역 회차 사실을 한 스냅샷에서 읽고 줄은 장부 규칙으로 만든다(#313).
const getAreaAnalysisProvider = {
  provide: GetAreaAnalysis,
  inject: [READ_SNAPSHOT, REGISTERED_BUSINESS_READER, AUCTION_LEDGER_READER, AREA_ANALYSIS_READER, CLOCK],
  useFactory: (
    snapshot: UnitOfWork,
    businesses: RegisteredBusinessReader,
    ledger: AuctionLedgerReader,
    reader: AreaAnalysisReader,
    clock: Clock,
  ) => new GetAreaAnalysis(snapshot, businesses, ledger, reader, clock),
};

const listOpenAuctionsProvider = {
  provide: ListOpenAuctions,
  inject: [OPEN_AUCTION_READER, CLOCK],
  useFactory: (reader: OpenAuctionReader, clock: Clock) => new ListOpenAuctions(reader, clock),
};

const summarizeOpenAuctionsProvider = {
  provide: SummarizeOpenAuctions,
  inject: [OPEN_AUCTION_SUMMARY_READER, CLOCK],
  useFactory: (reader: OpenAuctionSummaryReader, clock: Clock) => new SummarizeOpenAuctions(reader, clock),
};

// 등록 사업자 소유 판정과 mart 조회가 같은 스냅샷을 읽어야 하므로 use case가 읽기 경계도 함께 받는다.
const findMyBidObservationsProvider = {
  provide: FindMyBidObservations,
  inject: [READ_SNAPSHOT, REGISTERED_BUSINESS_READER, OWN_BID_READER],
  useFactory: (snapshot: UnitOfWork, businesses: RegisteredBusinessReader, reader: OwnBidReader) =>
    new FindMyBidObservations(snapshot, businesses, reader),
};

@Module({
  // 금액 화면 셋이 공고 배정 판정을 받는다(ADR 0071 결정 9).
  imports: [
    OperatorFirmModule,
    LearnedPickModule,
    BusinessAreaModule,
    ValueCheckModule,
    EntitlementModule,
    BusinessEatObservationModule,
    AuctionItemCellsModule,
    ValueOrderModule,
    OpeningDayModule,
    PastValuesModule,
    BidHistorySummaryModule,
  ],
  controllers: [
    AnalysisController,
    FloorLinesController,
    MyFloorBidsController,
    MyFloorRegionController,
    AuctionBidPositionController,
    AuctionController,
    AuctionRosterController,
    EligibilityAreaController,
    MyBidBoardController,
    MyBidBoardConditionsController,
    BusinessBidValueController,
    MyBidReviewController,
    AuctionLedgerController,
    MyAuctionLedgerController,
    MyAuctionReplayValuesController,
    MyAuctionModelValuesController,
    MyResultPeriodsController,
    MyWinnerRankingController,
    MyValueMethodWinsController,
    MyResultAuctionsController,
    MyHomeController,
    MyAreaAwardsController,
    AwardPointsController,
    NationalAwardPointsController,
    AreaMarketController,
    MyAreasController,
    OrganizationDetailController,
    FirmDetailController,
    HeadSearchController,
    OrganizationRecordController,
    AuctionDetailController,
    OperatorFirmLedgerController,
    AreaAnalysisController,
    MyBidObservationsController,
    NoticeBoardController,
    OrganizationRoundsController,
    OrganizationRoundHistoryController,
    MyOrganizationBidsController,
    AuctionRostersController,
    AnalysisMonthlyController,
    AnalysisOptionsController,
    PanelNoticeController,
    PanelTodayController,
  ],
  providers: [
    cachedAuctionRosterReaderProvider,
    cachedAuctionLedgerReaderProvider,
    getAuctionRosterProvider,
    findAuctionProvider,
    valueReadsProvider,
    decideMarketPickProvider,
    decideMorningHabitPickProvider,
    decideFirmValueModelsProvider,
    warmSegmentParticipationProvider,
    warmPastSplitsProvider,
    decideLearnedPickProvider,
    accountValueGateProvider,
    quietBidDisplayLedgerProvider,
    findAuctionBidPositionProvider,
    getMyBidBoardProvider,
    getMyBidBoardFacetsProvider,
    listMyBidBoardArrivalsProvider,
    getBusinessBidValueProvider,
    getMyBidReviewProvider,
    getAuctionLedgerProvider,
    getMyAuctionLedgerProvider,
    getMyAuctionReplayValuesProvider,
    getMyAuctionModelValuesProvider,
    myResultTallyReaderProvider,
    getMyResultPeriodsProvider,
    getMyWinnerRankingProvider,
    getMyValueMethodWinsProvider,
    listMyResultAuctionsProvider,
    getMyHomeProvider,
    listMyAreaAwardsProvider,
    listAreaAwardPointsProvider,
    listNationalAwardPointsProvider,
    areaMarketProvider,
    myAreaMarketProvider,
    getOrganizationDetailProvider,
    getFirmDetailProvider,
    searchFirmsProvider,
    searchHeadProvider,
    listOrganizationAwardPointsProvider,
    getMyOrganizationRecordProvider,
    getMyAuctionBidValuesProvider,
    getMyAuctionOutcomeProvider,
    getOperatorFirmLedgerProvider,
    getAreaAnalysisProvider,
    findAnalysisTimeSeriesProvider,
    findAnalysisHistoryProvider,
    findAnalysisDistributionProvider,
    findFloorLinesProvider,
    findFloorLineRegionsProvider,
    findMyFloorBidsProvider,
    findMyFloorRegionProvider,
    listOpenAuctionsProvider,
    summarizeOpenAuctionsProvider,
    listEligibilityAreasProvider,
    previewRegionCoverageProvider,
    findMyBidObservationsProvider,
    getMyNoticeValuesProvider,
    listOrganizationRoundsProvider,
    listOrganizationRoundHistoryProvider,
    listMyOrganizationBidsProvider,
    listAuctionRostersProvider,
    findAnalysisMonthlyProvider,
    findAnalysisRegionOptionsProvider,
    findAnalysisItemOptionsProvider,
    findAnalysisOrganizationOptionsProvider,
    decideBeforeOpeningValuesProvider,
    findAuctionRebidProvider,
    findAuctionItemReadingProvider,
    listMyRecentBidAreasProvider,
    listMyEnteredAuctionsProvider,
    getMyPanelNoticeProvider,
    listMyPanelTodayProvider,
  ],
})
export class ProcurementModule {}
