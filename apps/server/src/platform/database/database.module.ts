/** @module 책임: PostgreSQL 연결 수명주기를 감추고 목적별 조회·트랜잭션 port만 주입 가능하게 만든다. */
import { DynamicModule, Global, Module, type Provider } from "@nestjs/common";
import type { AccountRepository } from "../../modules/account/application/account-repository";
import type { AccountPassReader, AccountPassStore } from "../../modules/entitlement/application/account-pass-store";
import { DrizzleAccountPassStore } from "../../modules/entitlement/infrastructure/drizzle/drizzle-account-pass-store";
import type { MarketSeatAdminStore } from "../../modules/entitlement/application/market-seat-admin-store";
import { DrizzleMarketSeatAdminStore } from "../../modules/entitlement/infrastructure/drizzle/drizzle-market-seat-admin-store";
import type { SeatAssignmentStore } from "../../modules/entitlement/application/seat-assignment-store";
import {
  DrizzleSeatAssignmentStore,
  type SeatAssignmentDatabase,
} from "../../modules/entitlement/infrastructure/drizzle/drizzle-seat-assignment-store";
import { DrizzleAccountRepository } from "../../modules/account/infrastructure/drizzle/drizzle-account-repository";
import { DrizzleOperatorGrantReader } from "../../modules/account/infrastructure/drizzle/drizzle-operator-grant-reader";
import type { OperatorGrantReader } from "../auth/operator-grant-reader";
import { DrizzleRegisteredBusinessReader } from "../../modules/account/infrastructure/drizzle/drizzle-registered-business-reader";
import type { RegionPreferenceRepository } from "../../modules/account/application/region-preference-repository";
import type { ResultSeenCursorReader, ResultSeenCursorStore } from "../../modules/account/application/result-seen-cursor-repository";
import { DrizzleResultSeenCursorStore } from "../../modules/account/infrastructure/drizzle/drizzle-result-seen-cursor-store";
import type { ContactRepository } from "../../modules/account/application/contact-repository";
import { DrizzleContactRepository } from "../../modules/account/infrastructure/drizzle/drizzle-contact-repository";
import type { ReadinessReader } from "../../modules/account/application/readiness-reader";
import { DrizzleReadinessReader } from "../../modules/account/infrastructure/drizzle/drizzle-readiness-reader";
import { DrizzleRegionPreferenceRepository } from "../../modules/account/infrastructure/drizzle/drizzle-region-preference-repository";
import type { FilterCombinationRepository } from "../../modules/account/application/filter-combination-repository";
import { DrizzleFilterCombinationRepository } from "../../modules/account/infrastructure/drizzle/drizzle-filter-combination-repository";
import type { OpenAuctionFilterCountsReader } from "../../modules/procurement/application/count-open-auctions-for-filters";
import { DrizzleOpenAuctionFilterCountsReader } from "../../modules/procurement/infrastructure/drizzle/drizzle-open-auction-filter-counts-reader";
import type { EligibilityAreaReader } from "../../modules/procurement/application/eligibility-area-reader";
import { DrizzleEligibilityAreaReader } from "../../modules/procurement/infrastructure/drizzle/drizzle-eligibility-area-reader";
import { DrizzleOwnBidReader } from "../../modules/procurement/infrastructure/drizzle/drizzle-own-bid-reader";
import { DrizzleMarketRoundReader } from "../../modules/procurement/infrastructure/drizzle/drizzle-market-round-reader";
import { DrizzleMorningHabitReader } from "../../modules/procurement/infrastructure/drizzle/drizzle-morning-habit-reader";
import { DrizzleBidDisplayLedger } from "../../modules/procurement/infrastructure/drizzle/drizzle-bid-display-ledger";
import type { BidDisplayLedger } from "../../modules/procurement/application/bid-display-ledger";
import type { OperatorFirmReader } from "../../modules/procurement/application/operator-firm-reader";
import type { BidBoardArrivalReader } from "../../modules/procurement/application/bid-board-arrival-reader";
import type { BidBoardFacetReader } from "../../modules/procurement/application/bid-board-facet-reader";
import type { BidBoardItemHistoryReader } from "../../modules/procurement/application/bid-board-item-history-reader";
import type { BusinessAreaReader } from "../../modules/procurement/application/business-area-reader";
import type { OperatorCustomerReader } from "../../modules/account/application/operator-customer-reader";
import { DrizzleOperatorCustomerReader } from "../../modules/account/infrastructure/drizzle/drizzle-operator-customer-reader";
import type { OperatorCustomerChangeStore } from "../../modules/account/application/operator-customer-changes";
import { DrizzleOperatorCustomerChangeStore } from "../../modules/account/infrastructure/drizzle/drizzle-operator-customer-change-store";
import type { OperatorFirmSalesStore } from "../../modules/account/application/operator-firm-sales";
import type { OperatorNoteStore } from "../../modules/account/application/operator-notes";
import { DrizzleOperatorFirmSalesStore } from "../../modules/account/infrastructure/drizzle/drizzle-operator-firm-sales-store";
import { DrizzleOperatorNoteStore } from "../../modules/account/infrastructure/drizzle/drizzle-operator-note-store";
import type { OperatorTaskReader } from "../../modules/account/application/operator-task-reader";
import { DrizzleOperatorTaskReader } from "../../modules/account/infrastructure/drizzle/drizzle-operator-task-reader";
import type { PassTaskReader } from "../../modules/entitlement/application/pass-task-reader";
import { DrizzlePassTaskReader } from "../../modules/entitlement/infrastructure/drizzle/drizzle-pass-task-reader";
import type { OperatorRecentFirmStore } from "../../modules/procurement/application/operator-recent-firm-store";
import type { BusinessEatObservationStore } from "../../modules/procurement/application/business-eat-observation-store";
import {
  DrizzleBusinessEatObservationStore,
  type BusinessEatObservationDatabase,
} from "../../modules/procurement/infrastructure/drizzle/drizzle-business-eat-observation-store";
import { DrizzleOperatorFirmReader } from "../../modules/procurement/infrastructure/drizzle/drizzle-operator-firm-reader";
import { DrizzleBidBoardArrivalReader } from "../../modules/procurement/infrastructure/drizzle/drizzle-bid-board-arrival-reader";
import { DrizzleBidBoardFacetReader } from "../../modules/procurement/infrastructure/drizzle/drizzle-bid-board-facet-reader";
import { DrizzleBidBoardItemHistoryReader } from "../../modules/procurement/infrastructure/drizzle/drizzle-bid-board-item-history-reader";
import { DrizzleBusinessAreaReader } from "../../modules/procurement/infrastructure/drizzle/drizzle-business-area-reader";
import { DrizzleMyAuctionLedgerReader } from "../../modules/procurement/infrastructure/drizzle/drizzle-my-auction-ledger-reader";
import { DrizzleAwardPointsReader } from "../../modules/procurement/infrastructure/drizzle/drizzle-award-points-reader";
import { DrizzleNationalAwardPointsReader } from "../../modules/procurement/infrastructure/drizzle/drizzle-national-award-points-reader";
import { DrizzleAreaMarketReader } from "../../modules/procurement/infrastructure/drizzle/drizzle-area-market-reader";
import { DrizzleOrganizationDetailReader } from "../../modules/procurement/infrastructure/drizzle/drizzle-organization-detail-reader";
import { DrizzleFirmDetailReader } from "../../modules/procurement/infrastructure/drizzle/drizzle-firm-detail-reader";
import { DrizzleHeadSearchReader } from "../../modules/procurement/infrastructure/drizzle/drizzle-head-search-reader";
import {
  DrizzleFirmSearchUsageStore,
  type FirmSearchUsageDatabase,
} from "../../modules/procurement/infrastructure/drizzle/drizzle-firm-search-usage-store";
import { DrizzleAreaAwardsReader } from "../../modules/procurement/infrastructure/drizzle/drizzle-area-awards-reader";
import type { SharedCustomerReader } from "../../modules/procurement/application/shared-customer-reader";
import { DrizzleSharedCustomerReader } from "../../modules/procurement/infrastructure/drizzle/drizzle-shared-customer-reader";
import type { LearnedPickReader } from "../../modules/procurement/application/learned-pick-reader";
import type { LearnedPickDesignationStore } from "../../modules/procurement/application/learned-pick-designation-store";
import type { NumberLinkStore, FirmDescriber } from "../../modules/procurement/application/number-link-store";
import { DrizzleLearnedPickReader } from "../../modules/procurement/infrastructure/drizzle/drizzle-learned-pick-reader";
import { DrizzleLearnedPickDesignationStore } from "../../modules/procurement/infrastructure/drizzle/drizzle-learned-pick-designation-store";
import { DrizzleNumberLinkStore } from "../../modules/procurement/infrastructure/drizzle/drizzle-number-link-store";
import {
  DrizzleOperatorRecentFirmStore,
  type OperatorRecentFirmDatabase,
} from "../../modules/procurement/infrastructure/drizzle/drizzle-operator-recent-firm-store";
import { DrizzleBidReviewReader } from "../../modules/procurement/infrastructure/drizzle/drizzle-bid-review-reader";
import { DrizzleAuctionLedgerReader } from "../../modules/procurement/infrastructure/drizzle/drizzle-auction-ledger-reader";
import { DrizzleAreaAnalysisReader } from "../../modules/procurement/infrastructure/drizzle/drizzle-area-analysis-reader";
import type { AuctionReader } from "../../modules/procurement/application/auction-reader";
import type { AuctionRosterReader } from "../../modules/procurement/application/auction-roster-reader";
import { DrizzleAuctionRosterReader } from "../../modules/procurement/infrastructure/drizzle/drizzle-auction-roster-reader";
import type { OpenAuctionReader } from "../../modules/procurement/application/open-auction-reader";
import type { OpenAuctionSummaryReader } from "../../modules/procurement/application/open-auction-summary-reader";
import type { AnalysisConditionOptionsReader } from "../../modules/procurement/application/analysis-condition-options-reader";
import type { AnalysisHistoryReader } from "../../modules/procurement/application/analysis-history-reader";
import type { AnalysisDistributionReader } from "../../modules/procurement/application/analysis-distribution-reader";
import type { FloorLineReader } from "../../modules/procurement/application/floor-line-reader";
import type { ValueCheckScoreReader } from "../../modules/procurement/application/value-check-score-reader";
import type { ReplayValueReader } from "../../modules/procurement/application/auction-ledger-replay";
import type { CollectionMonitorReader } from "../../modules/operations/application/collection-monitor-reader";
import { DrizzleCollectionMonitorReader } from "../../modules/operations/infrastructure/drizzle/drizzle-collection-monitor-reader";
import type { IntakeStatusReader } from "../../modules/operations/application/intake-status-reader";
import { DrizzleIntakeStatusReader } from "../../modules/operations/infrastructure/drizzle/drizzle-intake-status-reader";
import { DrizzleIntakeTodayReader } from "../../modules/operations/infrastructure/drizzle/drizzle-intake-today-reader";
import type { ItemCellReader } from "../../modules/procurement/application/item-cell-reader";
import type { AnalysisTimeSeriesReader } from "../../modules/procurement/application/analysis-time-series-reader";
import type { CodeReader } from "../../modules/reference/application/code-reader";
import { DrizzleAuctionReader } from "../../modules/procurement/infrastructure/drizzle/drizzle-auction-reader";
import { DrizzleOpenAuctionReader } from "../../modules/procurement/infrastructure/drizzle/drizzle-open-auction-reader";
import { DrizzleOpenAuctionSummaryReader } from "../../modules/procurement/infrastructure/drizzle/drizzle-open-auction-summary-reader";
import { DrizzleAnalysisConditionOptionsReader } from "../../modules/procurement/infrastructure/drizzle/drizzle-analysis-condition-options-reader";
import { DrizzleAnalysisHistoryReader } from "../../modules/procurement/infrastructure/drizzle/drizzle-analysis-history-reader";
import { DrizzleAnalysisDistributionReader } from "../../modules/procurement/infrastructure/drizzle/drizzle-analysis-distribution-reader";
import { DrizzleFloorLineReader } from "../../modules/procurement/infrastructure/drizzle/drizzle-floor-line-reader";
import { DrizzleValueCheckScoreReader } from "../../modules/procurement/infrastructure/drizzle/drizzle-value-check-score-reader";
import { DrizzleReplayValueReader } from "../../modules/procurement/infrastructure/drizzle/drizzle-replay-value-reader";
import { DrizzleReplayAuctionFactReader } from "../../modules/procurement/infrastructure/drizzle/drizzle-replay-auction-fact-reader";
import { CachedSegmentMarketReader } from "../../modules/procurement/infrastructure/drizzle/cached-segment-market-reader";
import { DrizzleSegmentMarketReader } from "../../modules/procurement/infrastructure/drizzle/drizzle-segment-market-reader";
import { DrizzleItemCellReader } from "../../modules/procurement/infrastructure/drizzle/drizzle-item-cell-reader";
import { DrizzleMyFloorBidReader } from "../../modules/procurement/infrastructure/drizzle/drizzle-my-floor-bid-reader";
import { DrizzleAnalysisTimeSeriesReader } from "../../modules/procurement/infrastructure/drizzle/drizzle-analysis-time-series-reader";
import { DrizzleCodeReader } from "../../modules/reference/infrastructure/drizzle/drizzle-code-reader";
import type { Environment } from "../config/environment";
import type { DatabaseReadiness } from "../health/readiness-state";
import { createDatabaseReadiness } from "./database-readiness";
import { createManagedDatabase, ManagedDatabase } from "./managed-database";
import {
  ACCOUNT_REPOSITORY,
  OPERATOR_GRANT_READER,
  AUCTION_READER,
  AUCTION_ROSTER_READER,
  CODE_READER,
  DATABASE_CONNECTION,
  DATABASE_READINESS,
  ELIGIBILITY_AREA_READER,
  OPEN_AUCTION_READER,
  FILTER_COMBINATION_REPOSITORY,
  OPEN_AUCTION_FILTER_COUNTS_READER,
  OPEN_AUCTION_SUMMARY_READER,
  OWN_BID_READER,
  MARKET_ROUND_READER,
  SEGMENT_MARKET_READER,
  MORNING_HABIT_READER,
  BID_DISPLAY_LEDGER,
  BID_REVIEW_READER,
  AUCTION_LEDGER_READER,
  AREA_ANALYSIS_READER,
  READ_SNAPSHOT,
  REGION_PREFERENCE_REPOSITORY,
  RESULT_SEEN_CURSOR_READER,
  RESULT_SEEN_CURSOR_STORE,
  CONTACT_REPOSITORY,
  READINESS_READER,
  REGISTERED_BUSINESS_READER,
  UNIT_OF_WORK,
  ANALYSIS_CONDITION_OPTIONS_READER,
  ANALYSIS_DISTRIBUTION_READER,
  ANALYSIS_HISTORY_READER,
  FLOOR_LINE_READER,
  VALUE_CHECK_SCORE_READER,
  REPLAY_VALUE_READER,
  REPLAY_AUCTION_FACT_READER,
  COLLECTION_MONITOR_READER,
  INTAKE_STATUS_READER,
  INTAKE_TODAY_READER,
  ITEM_CELL_READER,
  MY_FLOOR_BID_READER,
  ANALYSIS_TIME_SERIES_READER,
  ACCOUNT_PASS_READER,
  ACCOUNT_PASS_STORE,
  MARKET_SEAT_ADMIN_STORE,
  SEAT_ASSIGNMENT_STORE,
  OPERATOR_FIRM_READER,
  BUSINESS_AREA_READER,
  BID_BOARD_FACET_READER,
  BID_BOARD_ARRIVAL_READER,
  BID_BOARD_ITEM_HISTORY_READER,
  MY_AUCTION_LEDGER_READER,
  AREA_AWARDS_READER,
  AWARD_POINTS_READER,
  NATIONAL_AWARD_POINTS_READER,
  AREA_MARKET_READER,
  ORGANIZATION_DETAIL_READER,
  FIRM_DETAIL_READER,
  FIRM_SEARCH_USAGE_STORE,
  HEAD_SEARCH_READER,
  OPERATOR_CUSTOMER_READER,
  OPERATOR_CUSTOMER_CHANGE_STORE,
  OPERATOR_NOTE_STORE,
  OPERATOR_FIRM_SALES_STORE,
  OPERATOR_TASK_READER,
  PASS_TASK_READER,
  SHARED_CUSTOMER_READER,
  OPERATOR_RECENT_FIRM_STORE,
  LEARNED_PICK_READER,
  LEARNED_PICK_DESIGNATION_STORE,
  NUMBER_LINK_STORE,
  BUSINESS_EAT_OBSERVATION_STORE,
} from "./database.tokens";
import { createUnitOfWork, type UnitOfWork } from "./unit-of-work";

export interface DatabaseModuleOverrides {
  /** bootstrap이 인증 전송보다 먼저 만든 연결이다. 주지 않으면 모듈이 자기 풀을 연다. */
  readonly connection?: ManagedDatabase;
  readonly readiness?: DatabaseReadiness;
  readonly accountRepository?: AccountRepository;
  readonly operatorGrantReader?: OperatorGrantReader;
  readonly regionPreferenceRepository?: RegionPreferenceRepository;
  readonly resultSeenCursorStore?: ResultSeenCursorReader & ResultSeenCursorStore;
  readonly contactRepository?: ContactRepository;
  readonly readinessReader?: ReadinessReader;
  readonly filterCombinationRepository?: FilterCombinationRepository;
  readonly accountPassStore?: AccountPassStore;
  readonly accountPassReader?: AccountPassReader;
  readonly marketSeatAdminStore?: MarketSeatAdminStore;
  readonly seatAssignmentStore?: SeatAssignmentStore;
  readonly openAuctionFilterCountsReader?: OpenAuctionFilterCountsReader;
  readonly eligibilityAreaReader?: EligibilityAreaReader;
  readonly auctionReader?: AuctionReader;
  readonly auctionRosterReader?: AuctionRosterReader;
  readonly openAuctionReader?: OpenAuctionReader;
  readonly openAuctionSummaryReader?: OpenAuctionSummaryReader;
  readonly analysisTimeSeriesReader?: AnalysisTimeSeriesReader;
  readonly analysisConditionOptionsReader?: AnalysisConditionOptionsReader;
  readonly analysisHistoryReader?: AnalysisHistoryReader;
  readonly analysisDistributionReader?: AnalysisDistributionReader;
  readonly floorLineReader?: FloorLineReader;
  readonly valueCheckScoreReader?: ValueCheckScoreReader;
  readonly replayValueReader?: ReplayValueReader;
  readonly collectionMonitorReader?: CollectionMonitorReader;
  readonly intakeStatusReader?: IntakeStatusReader;
  readonly itemCellReader?: ItemCellReader;
  readonly codeReader?: CodeReader;
  readonly bidDisplayLedger?: BidDisplayLedger;
  readonly operatorFirmReader?: OperatorFirmReader;
  readonly businessAreaReader?: BusinessAreaReader;
  readonly bidBoardFacetReader?: BidBoardFacetReader;
  readonly bidBoardArrivalReader?: BidBoardArrivalReader;
  readonly bidBoardItemHistoryReader?: BidBoardItemHistoryReader;
  readonly operatorCustomerReader?: OperatorCustomerReader;
  readonly operatorCustomerChangeStore?: OperatorCustomerChangeStore;
  readonly operatorNoteStore?: OperatorNoteStore;
  readonly operatorFirmSalesStore?: OperatorFirmSalesStore;
  readonly operatorTaskReader?: OperatorTaskReader;
  readonly passTaskReader?: PassTaskReader;
  readonly sharedCustomerReader?: SharedCustomerReader;
  readonly operatorRecentFirmStore?: OperatorRecentFirmStore;
  readonly businessEatObservationStore?: BusinessEatObservationStore;
  readonly learnedPickReader?: LearnedPickReader;
  readonly learnedPickDesignationStore?: LearnedPickDesignationStore;
  readonly numberLinkStore?: NumberLinkStore & FirmDescriber;
}

@Global()
@Module({})
export class DatabaseModule {
  /** DB client 수명주기는 감추고 readiness, 트랜잭션, 조회 포트처럼 목적이 제한된 권한만 내보낸다. */
  static forRuntime(
    environment: Environment,
    overrides: DatabaseModuleOverrides = {},
  ): DynamicModule {
    const providers: Provider[] = [
      {
        provide: DATABASE_CONNECTION,
        useFactory: () => overrides.connection ?? createManagedDatabase(environment.databaseUrl),
      },
      {
        provide: DATABASE_READINESS,
        inject: [DATABASE_CONNECTION],
        useFactory: (connection: ManagedDatabase): DatabaseReadiness =>
          overrides.readiness ?? createDatabaseReadiness(connection.database),
      },
      {
        provide: UNIT_OF_WORK,
        inject: [DATABASE_CONNECTION],
        useFactory: (connection: ManagedDatabase): UnitOfWork => createUnitOfWork({
          transaction: (work) => connection.database.transaction((transaction) => work(transaction)),
        }),
      },
      {
        /**
         * 개인 조회 하나가 권한 판정과 사실 조회를 같은 시점에서 읽게 하는 경계다. `repeatable read`인
         * 이유는 그 둘 사이에 커밋된 변경이 보이면 권한과 자료가 어긋난 응답이 만들어지기 때문이고,
         * `read only`인 이유는 읽기 경로가 쓰기 권한을 갖지 않아야 하기 때문이다.
         */
        provide: READ_SNAPSHOT,
        inject: [DATABASE_CONNECTION],
        useFactory: (connection: ManagedDatabase): UnitOfWork => createUnitOfWork({
          transaction: (work) => connection.database.transaction(
            (transaction) => work(transaction),
            { isolationLevel: "repeatable read", accessMode: "read only" },
          ),
        }),
      },
      {
        // 스냅샷 handle만 받아 읽으므로 연결을 직접 들지 않는다.
        provide: REGISTERED_BUSINESS_READER,
        useValue: new DrizzleRegisteredBusinessReader(),
      },
      {
        provide: OWN_BID_READER,
        useValue: new DrizzleOwnBidReader(),
      },
      {
        // 스냅샷 handle만 받아 읽으므로 연결을 직접 들지 않는다.
        provide: MARKET_ROUND_READER,
        useValue: new DrizzleMarketRoundReader(),
      },
      {
        // 값 모델 V6(ADR 0122)도 스냅샷 handle만 받아 읽는다. 전국 참여 수 집계는 창마다 한 번만 읽는다(ADR 0124).
        provide: SEGMENT_MARKET_READER,
        useValue: new CachedSegmentMarketReader(new DrizzleSegmentMarketReader()),
      },
      {
        // 매달 맞춤 읽기와 같이 스냅샷 handle만 받아 읽는다.
        provide: MORNING_HABIT_READER,
        useValue: new DrizzleMorningHabitReader(),
      },
      {
        // 장부는 읽기 스냅샷 밖의 독립 문장으로 쓴다(ADR 0068).
        provide: BID_DISPLAY_LEDGER,
        inject: [DATABASE_CONNECTION],
        useFactory: (connection: ManagedDatabase): BidDisplayLedger =>
          overrides.bidDisplayLedger ?? new DrizzleBidDisplayLedger(connection.database),
      },
      {
        // 복기도 맞춤처럼 스냅샷 handle만 받아 읽는다.
        provide: BID_REVIEW_READER,
        useValue: new DrizzleBidReviewReader(),
      },
      {
        // 공고 장부도 등록 사업장 판정과 같은 스냅샷 handle만 받아 읽는다.
        provide: AUCTION_LEDGER_READER,
        useValue: new DrizzleAuctionLedgerReader(),
      },
      {
        // 결과 화면 장부는 스냅샷 handle로 읽고, 바뀐 줄만 build 비교라 연결을 직접 쓴다(#924).
        provide: MY_AUCTION_LEDGER_READER,
        inject: [DATABASE_CONNECTION],
        useFactory: (connection: ManagedDatabase) => new DrizzleMyAuctionLedgerReader(connection.database),
      },
      {
        // 내 지역 다른 공고도 등록 사업장 판정과 같은 스냅샷 handle만 받아 읽는다(#924).
        provide: AREA_AWARDS_READER,
        useValue: new DrizzleAreaAwardsReader(),
      },
      {
        provide: AWARD_POINTS_READER,
        inject: [DATABASE_CONNECTION],
        useFactory: (connection: ManagedDatabase) => new DrizzleAwardPointsReader(connection.database),
      },
      {
        // 전국 낙찰 옅은 점도 활성 지역 mart build 하나를 고정해 한 문장으로 읽는다(#1044).
        provide: NATIONAL_AWARD_POINTS_READER,
        inject: [DATABASE_CONNECTION],
        useFactory: (connection: ManagedDatabase) => new DrizzleNationalAwardPointsReader(connection.database),
      },
      {
        // 심화 분석 지역 숫자도 활성 지역 mart build 하나를 고정해 읽는다(#926).
        provide: AREA_MARKET_READER,
        inject: [DATABASE_CONNECTION],
        useFactory: (connection: ManagedDatabase) => new DrizzleAreaMarketReader(connection.database),
      },
      {
        provide: ORGANIZATION_DETAIL_READER,
        inject: [DATABASE_CONNECTION],
        useFactory: (connection: ManagedDatabase) => new DrizzleOrganizationDetailReader(connection.database),
      },
      {
        provide: FIRM_DETAIL_READER,
        inject: [DATABASE_CONNECTION],
        useFactory: (connection: ManagedDatabase) => new DrizzleFirmDetailReader(connection.database),
      },
      {
        provide: HEAD_SEARCH_READER,
        inject: [DATABASE_CONNECTION],
        useFactory: (connection: ManagedDatabase) => new DrizzleHeadSearchReader(connection.database),
      },
      {
        provide: FIRM_SEARCH_USAGE_STORE,
        inject: [DATABASE_CONNECTION],
        useFactory: (connection: ManagedDatabase) =>
          new DrizzleFirmSearchUsageStore(connection.database as unknown as FirmSearchUsageDatabase),
      },
      {
        // 심화 분석도 등록 사업장 판정과 같은 스냅샷 handle만 받아 읽는다.
        provide: AREA_ANALYSIS_READER,
        useValue: new DrizzleAreaAnalysisReader(),
      },
      {
        // 하한선 자리의 내 투찰도 등록 사업자 목록과 같은 스냅샷에서 읽는다.
        provide: MY_FLOOR_BID_READER,
        useValue: new DrizzleMyFloorBidReader(),
      },
      {
        provide: AUCTION_READER,
        inject: [DATABASE_CONNECTION],
        useFactory: (connection: ManagedDatabase): AuctionReader =>
          overrides.auctionReader ?? new DrizzleAuctionReader(connection.database),
      },
      {
        provide: OPEN_AUCTION_READER,
        inject: [DATABASE_CONNECTION],
        useFactory: (connection: ManagedDatabase): OpenAuctionReader =>
          overrides.openAuctionReader ?? new DrizzleOpenAuctionReader(connection.database),
      },
      {
        provide: OPEN_AUCTION_SUMMARY_READER,
        inject: [DATABASE_CONNECTION],
        useFactory: (connection: ManagedDatabase): OpenAuctionSummaryReader =>
          overrides.openAuctionSummaryReader ?? new DrizzleOpenAuctionSummaryReader(connection.database),
      },
      {
        provide: AUCTION_ROSTER_READER,
        inject: [DATABASE_CONNECTION],
        useFactory: (connection: ManagedDatabase): AuctionRosterReader =>
          overrides.auctionRosterReader ?? new DrizzleAuctionRosterReader(connection.database),
      },
      {
        provide: ANALYSIS_TIME_SERIES_READER,
        inject: [DATABASE_CONNECTION],
        useFactory: (connection: ManagedDatabase): AnalysisTimeSeriesReader =>
          overrides.analysisTimeSeriesReader ?? new DrizzleAnalysisTimeSeriesReader(connection.database),
      },
      {
        provide: ANALYSIS_CONDITION_OPTIONS_READER,
        inject: [DATABASE_CONNECTION],
        useFactory: (connection: ManagedDatabase): AnalysisConditionOptionsReader =>
          overrides.analysisConditionOptionsReader
            ?? new DrizzleAnalysisConditionOptionsReader(connection.database),
      },
      {
        provide: ANALYSIS_HISTORY_READER,
        inject: [DATABASE_CONNECTION],
        useFactory: (connection: ManagedDatabase): AnalysisHistoryReader =>
          overrides.analysisHistoryReader ?? new DrizzleAnalysisHistoryReader(connection.database),
      },
      {
        provide: ANALYSIS_DISTRIBUTION_READER,
        inject: [DATABASE_CONNECTION],
        useFactory: (connection: ManagedDatabase): AnalysisDistributionReader =>
          overrides.analysisDistributionReader ?? new DrizzleAnalysisDistributionReader(connection.database),
      },
      {
        provide: FLOOR_LINE_READER,
        inject: [DATABASE_CONNECTION],
        useFactory: (connection: ManagedDatabase): FloorLineReader =>
          overrides.floorLineReader ?? new DrizzleFloorLineReader(connection.database),
      },
      {
        provide: ITEM_CELL_READER,
        inject: [DATABASE_CONNECTION],
        useFactory: (connection: ManagedDatabase): ItemCellReader =>
          overrides.itemCellReader ?? new DrizzleItemCellReader(connection.database),
      },
      {
        provide: CODE_READER,
        inject: [DATABASE_CONNECTION],
        useFactory: (connection: ManagedDatabase): CodeReader =>
          overrides.codeReader ?? new DrizzleCodeReader(connection.database),
      },
      {
        provide: ACCOUNT_REPOSITORY,
        inject: [DATABASE_CONNECTION],
        useFactory: (connection: ManagedDatabase): AccountRepository =>
          overrides.accountRepository ?? new DrizzleAccountRepository(connection.database),
      },
      {
        provide: OPERATOR_GRANT_READER,
        inject: [DATABASE_CONNECTION],
        useFactory: (connection: ManagedDatabase): OperatorGrantReader =>
          overrides.operatorGrantReader ?? new DrizzleOperatorGrantReader(connection.database),
      },
      {
        provide: REGION_PREFERENCE_REPOSITORY,
        inject: [DATABASE_CONNECTION],
        useFactory: (connection: ManagedDatabase): RegionPreferenceRepository =>
          overrides.regionPreferenceRepository ?? new DrizzleRegionPreferenceRepository(connection.database),
      },
      {
        provide: RESULT_SEEN_CURSOR_READER,
        inject: [DATABASE_CONNECTION],
        useFactory: (connection: ManagedDatabase): ResultSeenCursorReader =>
          overrides.resultSeenCursorStore ?? new DrizzleResultSeenCursorStore(connection.database),
      },
      {
        provide: RESULT_SEEN_CURSOR_STORE,
        inject: [DATABASE_CONNECTION],
        useFactory: (connection: ManagedDatabase): ResultSeenCursorStore =>
          overrides.resultSeenCursorStore ?? new DrizzleResultSeenCursorStore(connection.database),
      },
      {
        provide: CONTACT_REPOSITORY,
        inject: [DATABASE_CONNECTION],
        useFactory: (connection: ManagedDatabase): ContactRepository =>
          overrides.contactRepository ?? new DrizzleContactRepository(connection.database),
      },
      {
        provide: READINESS_READER,
        inject: [DATABASE_CONNECTION],
        useFactory: (connection: ManagedDatabase): ReadinessReader =>
          overrides.readinessReader ?? new DrizzleReadinessReader(connection.database),
      },
      {
        provide: ELIGIBILITY_AREA_READER,
        inject: [DATABASE_CONNECTION],
        useFactory: (connection: ManagedDatabase): EligibilityAreaReader =>
          overrides.eligibilityAreaReader ?? new DrizzleEligibilityAreaReader(connection.database),
      },
      {
        provide: FILTER_COMBINATION_REPOSITORY,
        inject: [DATABASE_CONNECTION],
        useFactory: (connection: ManagedDatabase): FilterCombinationRepository =>
          overrides.filterCombinationRepository ?? new DrizzleFilterCombinationRepository(connection.database),
      },
      {
        provide: ACCOUNT_PASS_READER,
        inject: [DATABASE_CONNECTION],
        useFactory: (connection: ManagedDatabase): AccountPassReader =>
          overrides.accountPassReader
            ?? new DrizzleAccountPassStore(connection.database as unknown as SeatAssignmentDatabase),
      },
      {
        provide: ACCOUNT_PASS_STORE,
        inject: [DATABASE_CONNECTION],
        useFactory: (connection: ManagedDatabase): AccountPassStore =>
          overrides.accountPassStore
            ?? new DrizzleAccountPassStore(connection.database as unknown as SeatAssignmentDatabase),
      },
      {
        provide: MARKET_SEAT_ADMIN_STORE,
        inject: [DATABASE_CONNECTION],
        useFactory: (connection: ManagedDatabase): MarketSeatAdminStore =>
          overrides.marketSeatAdminStore
            ?? new DrizzleMarketSeatAdminStore(connection.database as unknown as SeatAssignmentDatabase),
      },
      {
        provide: SEAT_ASSIGNMENT_STORE,
        inject: [DATABASE_CONNECTION],
        useFactory: (connection: ManagedDatabase): SeatAssignmentStore =>
          overrides.seatAssignmentStore
            ?? new DrizzleSeatAssignmentStore(connection.database as unknown as SeatAssignmentDatabase),
      },
      {
        provide: OPERATOR_CUSTOMER_READER,
        inject: [DATABASE_CONNECTION],
        useFactory: (connection: ManagedDatabase): OperatorCustomerReader =>
          overrides.operatorCustomerReader ?? new DrizzleOperatorCustomerReader(connection.database),
      },
      {
        provide: OPERATOR_CUSTOMER_CHANGE_STORE,
        inject: [DATABASE_CONNECTION],
        useFactory: (connection: ManagedDatabase): OperatorCustomerChangeStore =>
          overrides.operatorCustomerChangeStore ?? new DrizzleOperatorCustomerChangeStore(connection.database),
      },
      {
        provide: OPERATOR_NOTE_STORE,
        inject: [DATABASE_CONNECTION],
        useFactory: (connection: ManagedDatabase): OperatorNoteStore =>
          overrides.operatorNoteStore ?? new DrizzleOperatorNoteStore(connection.database),
      },
      {
        provide: OPERATOR_FIRM_SALES_STORE,
        inject: [DATABASE_CONNECTION],
        useFactory: (connection: ManagedDatabase): OperatorFirmSalesStore =>
          overrides.operatorFirmSalesStore ?? new DrizzleOperatorFirmSalesStore(connection.database),
      },
      {
        provide: OPERATOR_TASK_READER,
        inject: [DATABASE_CONNECTION],
        useFactory: (connection: ManagedDatabase): OperatorTaskReader =>
          overrides.operatorTaskReader ?? new DrizzleOperatorTaskReader(connection.database),
      },
      {
        provide: PASS_TASK_READER,
        inject: [DATABASE_CONNECTION],
        useFactory: (connection: ManagedDatabase): PassTaskReader =>
          overrides.passTaskReader ?? new DrizzlePassTaskReader(connection.database as unknown as SeatAssignmentDatabase),
      },
      {
        provide: SHARED_CUSTOMER_READER,
        inject: [DATABASE_CONNECTION],
        useFactory: (connection: ManagedDatabase): SharedCustomerReader =>
          overrides.sharedCustomerReader ?? new DrizzleSharedCustomerReader(connection.database),
      },
      {
        provide: OPERATOR_FIRM_READER,
        inject: [DATABASE_CONNECTION],
        useFactory: (connection: ManagedDatabase): OperatorFirmReader =>
          overrides.operatorFirmReader ?? new DrizzleOperatorFirmReader(connection.database),
      },
      {
        provide: BUSINESS_AREA_READER,
        inject: [DATABASE_CONNECTION],
        useFactory: (connection: ManagedDatabase): BusinessAreaReader =>
          overrides.businessAreaReader
            ?? new DrizzleBusinessAreaReader(connection.database),
      },
      {
        // 넣을 공고 조건 건수·바뀐 줄·첫 품목 재료는 목록 reader와 바뀌는 까닭이 달라 따로 둔다(#919).
        provide: BID_BOARD_FACET_READER,
        inject: [DATABASE_CONNECTION],
        useFactory: (connection: ManagedDatabase): BidBoardFacetReader =>
          overrides.bidBoardFacetReader ?? new DrizzleBidBoardFacetReader(connection.database),
      },
      {
        provide: BID_BOARD_ARRIVAL_READER,
        inject: [DATABASE_CONNECTION],
        useFactory: (connection: ManagedDatabase): BidBoardArrivalReader =>
          overrides.bidBoardArrivalReader ?? new DrizzleBidBoardArrivalReader(connection.database),
      },
      {
        provide: BID_BOARD_ITEM_HISTORY_READER,
        inject: [DATABASE_CONNECTION],
        useFactory: (connection: ManagedDatabase): BidBoardItemHistoryReader =>
          overrides.bidBoardItemHistoryReader ?? new DrizzleBidBoardItemHistoryReader(connection.database),
      },
      {
        // 값 줄·build·모형 근거·입력 열 비교를 한 문장으로 읽는다. 읽기 스냅샷을 따로 잡지 않아도 한 build만 본다.
        provide: LEARNED_PICK_READER,
        inject: [DATABASE_CONNECTION],
        useFactory: (connection: ManagedDatabase): LearnedPickReader =>
          overrides.learnedPickReader ?? new DrizzleLearnedPickReader(connection.database),
      },
      {
        // 학습 지정과 연결 계정 결정은 등록 대조와 같은 transaction에서 읽고 쓴다. 연결 저장소가 업체 관측 이름도 붙인다.
        provide: LEARNED_PICK_DESIGNATION_STORE,
        useFactory: (): LearnedPickDesignationStore =>
          overrides.learnedPickDesignationStore ?? new DrizzleLearnedPickDesignationStore(),
      },
      {
        provide: NUMBER_LINK_STORE,
        useFactory: (): NumberLinkStore & FirmDescriber => overrides.numberLinkStore ?? new DrizzleNumberLinkStore(),
      },
      {
        // 남기기와 잘라 내기를 한 transaction에서 하므로 연결을 든다. 넣을 값의 출처가 아니라 장부와 같은 transaction에 묶지 않는다.
        provide: OPERATOR_RECENT_FIRM_STORE,
        inject: [DATABASE_CONNECTION],
        useFactory: (connection: ManagedDatabase): OperatorRecentFirmStore =>
          overrides.operatorRecentFirmStore
            ?? new DrizzleOperatorRecentFirmStore(connection.database as unknown as OperatorRecentFirmDatabase),
      },
      {
        // 관측은 읽기 스냅샷 밖의 독립 문장으로 쓴다. 읽기 전용 transaction 안에서는 쓸 수 없다.
        provide: BUSINESS_EAT_OBSERVATION_STORE,
        inject: [DATABASE_CONNECTION],
        useFactory: (connection: ManagedDatabase): BusinessEatObservationStore =>
          overrides.businessEatObservationStore
            ?? new DrizzleBusinessEatObservationStore(connection.database as unknown as BusinessEatObservationDatabase),
      },
      {
        provide: OPEN_AUCTION_FILTER_COUNTS_READER,
        inject: [DATABASE_CONNECTION],
        useFactory: (connection: ManagedDatabase): OpenAuctionFilterCountsReader =>
          overrides.openAuctionFilterCountsReader ?? new DrizzleOpenAuctionFilterCountsReader(connection.database),
      },
      {
        provide: VALUE_CHECK_SCORE_READER,
        inject: [DATABASE_CONNECTION],
        useFactory: (connection: ManagedDatabase): ValueCheckScoreReader =>
          overrides.valueCheckScoreReader ?? new DrizzleValueCheckScoreReader(connection.database),
      },
      {
        provide: REPLAY_VALUE_READER,
        inject: [DATABASE_CONNECTION, VALUE_CHECK_SCORE_READER],
        useFactory: (connection: ManagedDatabase, scores: ValueCheckScoreReader): ReplayValueReader =>
          overrides.replayValueReader ?? new DrizzleReplayValueReader(connection.database, scores),
      },
      {
        // 공고 상세 eatbid 줄의 회차 사실은 사업장 소유 판정과 같은 스냅샷 handle로 읽는다(#1175).
        provide: REPLAY_AUCTION_FACT_READER,
        useValue: new DrizzleReplayAuctionFactReader(),
      },
      {
        provide: COLLECTION_MONITOR_READER,
        inject: [DATABASE_CONNECTION],
        useFactory: (connection: ManagedDatabase): CollectionMonitorReader =>
          overrides.collectionMonitorReader ?? new DrizzleCollectionMonitorReader(connection.database),
      },
      {
        provide: INTAKE_STATUS_READER,
        inject: [DATABASE_CONNECTION],
        useFactory: (connection: ManagedDatabase): IntakeStatusReader =>
          overrides.intakeStatusReader ?? new DrizzleIntakeStatusReader(connection.database),
      },
      {
        // 오늘 수집도 원장·mart 읽기뿐이다. 활성 build 하나를 고정해 회차 띠와 줄을 읽는다(#927).
        provide: INTAKE_TODAY_READER,
        inject: [DATABASE_CONNECTION],
        useFactory: (connection: ManagedDatabase) => new DrizzleIntakeTodayReader(connection.database),
      },
    ];
    return {
      global: true,
      module: DatabaseModule,
      providers,
      exports: [
        ACCOUNT_REPOSITORY,
        VALUE_CHECK_SCORE_READER,
        REPLAY_VALUE_READER,
        REPLAY_AUCTION_FACT_READER,
        COLLECTION_MONITOR_READER,
        INTAKE_STATUS_READER,
        INTAKE_TODAY_READER,
        OPERATOR_GRANT_READER,
        REGION_PREFERENCE_REPOSITORY,
        RESULT_SEEN_CURSOR_READER,
        RESULT_SEEN_CURSOR_STORE,
        CONTACT_REPOSITORY,
        READINESS_READER,
        FILTER_COMBINATION_REPOSITORY,
        ACCOUNT_PASS_READER,
        ACCOUNT_PASS_STORE,
        MARKET_SEAT_ADMIN_STORE,
        SEAT_ASSIGNMENT_STORE,
        OPERATOR_FIRM_READER,
        BUSINESS_AREA_READER,
        BID_BOARD_FACET_READER,
        BID_BOARD_ARRIVAL_READER,
        BID_BOARD_ITEM_HISTORY_READER,
        MY_AUCTION_LEDGER_READER,
        AREA_AWARDS_READER,
        AWARD_POINTS_READER,
        NATIONAL_AWARD_POINTS_READER,
        AREA_MARKET_READER,
        ORGANIZATION_DETAIL_READER,
        FIRM_DETAIL_READER,
        FIRM_SEARCH_USAGE_STORE,
        HEAD_SEARCH_READER,
        OPERATOR_CUSTOMER_READER,
        OPERATOR_CUSTOMER_CHANGE_STORE,
        OPERATOR_NOTE_STORE,
        OPERATOR_FIRM_SALES_STORE,
        OPERATOR_TASK_READER,
        PASS_TASK_READER,
        SHARED_CUSTOMER_READER,
        OPERATOR_RECENT_FIRM_STORE,
        BUSINESS_EAT_OBSERVATION_STORE,
        LEARNED_PICK_READER,
  LEARNED_PICK_DESIGNATION_STORE,
  NUMBER_LINK_STORE,
        OPEN_AUCTION_FILTER_COUNTS_READER,
        ELIGIBILITY_AREA_READER,
        DATABASE_READINESS,
        UNIT_OF_WORK,
        READ_SNAPSHOT,
        REGISTERED_BUSINESS_READER,
        OWN_BID_READER,
        MARKET_ROUND_READER,
        SEGMENT_MARKET_READER,
        MORNING_HABIT_READER,
        BID_DISPLAY_LEDGER,
        BID_REVIEW_READER,
        AUCTION_LEDGER_READER,
        AREA_ANALYSIS_READER,
        AUCTION_READER,
        AUCTION_ROSTER_READER,
        OPEN_AUCTION_READER,
        OPEN_AUCTION_SUMMARY_READER,
        ANALYSIS_TIME_SERIES_READER,
        ANALYSIS_CONDITION_OPTIONS_READER,
        ANALYSIS_HISTORY_READER,
        ANALYSIS_DISTRIBUTION_READER,
        FLOOR_LINE_READER,
        ITEM_CELL_READER,
        MY_FLOOR_BID_READER,
        CODE_READER,
      ],
    };
  }
}
