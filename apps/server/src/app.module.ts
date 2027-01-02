/** @module 책임: 검증이 끝난 환경과 어댑터를 주입받아 루트 Nest 모듈 그래프를 조립만 한다. */
import { DynamicModule, Module, type Type } from "@nestjs/common";
import type { Clock } from "@eatbid/domain";
import { AuthModule } from "./platform/auth/auth.module";
import type { SessionAuthenticator } from "./platform/auth/session-authenticator";
import { ClockModule } from "./platform/clock/clock.module";
import { EffectModule } from "./platform/effect/effect.module";
import { PlatformConfigModule } from "./platform/config/config.module";
import type { Environment } from "./platform/config/environment";
import { ExtensionModule } from "./platform/extension/extension.module";
import { HealthModule, type DatabaseReadiness } from "./platform/health/health.module";
import { ReadinessState } from "./platform/health/readiness-state";
import { LoggingModule, type RedactingJsonLogger } from "./platform/logging/logging.module";
import { RequestContextModule, type RequestContextStore } from "./platform/request-context/request-context.module";
import { DatabaseModule } from "./platform/database/database.module";
import type { ManagedDatabase } from "./platform/database/managed-database";
import type { AuctionReader } from "./modules/procurement/application/auction-reader";
import type { AuctionRosterReader } from "./modules/procurement/application/auction-roster-reader";
import type { OpenAuctionReader } from "./modules/procurement/application/open-auction-reader";
import type { EligibilityAreaReader } from "./modules/procurement/application/eligibility-area-reader";
import type { AnalysisTimeSeriesReader } from "./modules/procurement/application/analysis-time-series-reader";
import type { CodeReader } from "./modules/reference/application/code-reader";
import type { AccountRepository } from "./modules/account/application/account-repository";
import type { OperatorGrantReader } from "./platform/auth/operator-grant-reader";
import type { RegionPreferenceRepository } from "./modules/account/application/region-preference-repository";
import type { ResultSeenCursorReader, ResultSeenCursorStore } from "./modules/account/application/result-seen-cursor-repository";
import type { ContactRepository } from "./modules/account/application/contact-repository";
import type { ReadinessReader } from "./modules/account/application/readiness-reader";
import { AccountModule } from "./modules/account/account.module";
import { FirmRecordModule } from "./modules/account/firm-record/firm-record.module";
import { OperatorCallScriptModule } from "./modules/account/operator-call-script/operator-call-script.module";
import { OperatorFirmCallModule } from "./modules/account/operator-firm-call/operator-firm-call.module";
import { OperatorFirmListModule } from "./modules/account/operator-firm-list/operator-firm-list.module";
import { OperatorFirmPhoneModule } from "./modules/account/operator-firm-phone/operator-firm-phone.module";
import { OperatorFirmValueComparisonModule } from "./modules/account/operator-firm-value-comparison/operator-firm-value-comparison.module";
import { OperatorTrialAccountModule } from "./modules/account/operator-trial-account/operator-trial-account.module";
import { OperatorTaskModule } from "./modules/account/operator-task.module";
import { EntitlementModule } from "./modules/entitlement/entitlement.module";
import type { AccountPassReader, AccountPassStore } from "./modules/entitlement/application/account-pass-store";
import type { NoticeSeatReader } from "./modules/entitlement/shared/notice-seats/application/notice-seat-reader";
import { NoticeSeatsModule } from "./modules/entitlement/shared/notice-seats/notice-seats.module";
import type { MarketSeatAdminStore } from "./modules/entitlement/application/market-seat-admin-store";
import type { SeatAssignmentStore } from "./modules/entitlement/application/seat-assignment-store";
import type { OperatorFirmReader } from "./modules/procurement/application/operator-firm-reader";
import type { BidBoardArrivalReader } from "./modules/procurement/application/bid-board-arrival-reader";
import type { BidBoardFacetReader } from "./modules/procurement/application/bid-board-facet-reader";
import type { BidBoardItemHistoryReader } from "./modules/procurement/application/bid-board-item-history-reader";
import type { BusinessAreaReader } from "./modules/procurement/application/business-area-reader";
import type { OperatorCustomerReader } from "./modules/account/application/operator-customer-reader";
import type { OperatorTaskReader } from "./modules/account/application/operator-task-reader";
import type { PassTaskReader } from "./modules/entitlement/application/pass-task-reader";
import type { OperatorRecentFirmStore } from "./modules/procurement/application/operator-recent-firm-store";
import type { LearnedPickFirmsReader } from "./modules/procurement/application/learned-pick-reader";
import type { ValueCheckScoreReader } from "./modules/procurement/application/value-check-score-reader";
import type { LearnedPickDesignationStore } from "./modules/procurement/application/learned-pick-designation-store";
import type { CollectionMonitorReader } from "./modules/operations/application/collection-monitor-reader";
import { OperationsModule } from "./modules/operations/operations.module";
import { ProcurementModule } from "./modules/procurement/procurement.module";
import { ReferenceModule } from "./modules/reference/reference.module";

@Module({
  imports: [EffectModule],
})
export class AppModule {
  /**
   * 루트 모듈은 조립만 담당한다. 환경 검증과 어댑터 생성이 끝난 값을 주입해야
   * 테스트 대역이 운영 부트스트랩을 우회하거나 모듈 로딩 중 I/O를 시작하지 않는다.
   */
  static forRuntime(runtime: AppModuleRuntime): DynamicModule {
    return {
      module: AppModule,
      imports: [
        PlatformConfigModule.forEnvironment(runtime.environment),
        ClockModule.forClock(runtime.clock),
        LoggingModule.forLogger(runtime.logger),
        RequestContextModule.forStore(runtime.requestContext),
        DatabaseModule.forRuntime(runtime.environment, {
          connection: runtime.connection,
          readiness: runtime.databaseReadiness,
          auctionReader: runtime.auctionReader,
          auctionRosterReader: runtime.auctionRosterReader,
          openAuctionReader: runtime.openAuctionReader,
          eligibilityAreaReader: runtime.eligibilityAreaReader,
          analysisTimeSeriesReader: runtime.analysisTimeSeriesReader,
          codeReader: runtime.codeReader,
          accountRepository: runtime.accountRepository,
          operatorGrantReader: runtime.operatorGrantReader,
          regionPreferenceRepository: runtime.regionPreferenceRepository,
          resultSeenCursorStore: runtime.resultSeenCursorStore,
          contactRepository: runtime.contactRepository,
          readinessReader: runtime.readinessReader,
          accountPassStore: runtime.accountPassStore,
          accountPassReader: runtime.accountPassReader,
          marketSeatAdminStore: runtime.marketSeatAdminStore,
          seatAssignmentStore: runtime.seatAssignmentStore,
          operatorFirmReader: runtime.operatorFirmReader,
          collectionMonitorReader: runtime.collectionMonitorReader,
          businessAreaReader: runtime.businessAreaReader,
          bidBoardFacetReader: runtime.bidBoardFacetReader,
          bidBoardArrivalReader: runtime.bidBoardArrivalReader,
          bidBoardItemHistoryReader: runtime.bidBoardItemHistoryReader,
          operatorCustomerReader: runtime.operatorCustomerReader,
          operatorTaskReader: runtime.operatorTaskReader,
          passTaskReader: runtime.passTaskReader,
          operatorRecentFirmStore: runtime.operatorRecentFirmStore,
          learnedPickReader: runtime.learnedPickReader,
          valueCheckScoreReader: runtime.valueCheckScoreReader,
          learnedPickDesignationStore: runtime.learnedPickDesignationStore,
        }),
        AuthModule.forRuntime({ sessionAuthenticator: runtime.sessionAuthenticator ?? null }),
        HealthModule.forState(runtime.readiness),
        NoticeSeatsModule.forRuntime({ reader: runtime.noticeSeatReader }),
        ExtensionModule,
        AccountModule,
        OperatorTaskModule,
        OperatorFirmListModule,
        OperatorFirmCallModule,
        OperatorFirmPhoneModule,
        OperatorFirmValueComparisonModule,
        FirmRecordModule,
        OperatorCallScriptModule,
        OperatorTrialAccountModule,
        EntitlementModule,
        ProcurementModule,
        ReferenceModule,
        OperationsModule,
        ...(runtime.testOnlyImports ?? []),
      ],
    };
  }
}

export interface AppModuleRuntime {
  readonly environment: Environment;
  readonly clock: Clock;
  readonly logger: RedactingJsonLogger;
  readonly requestContext: RequestContextStore;
  readonly readiness: ReadinessState;
  readonly databaseReadiness?: DatabaseReadiness;
  readonly auctionReader?: AuctionReader;
  readonly auctionRosterReader?: AuctionRosterReader;
  readonly openAuctionReader?: OpenAuctionReader;
  readonly eligibilityAreaReader?: EligibilityAreaReader;
  readonly analysisTimeSeriesReader?: AnalysisTimeSeriesReader;
  readonly codeReader?: CodeReader;
  readonly accountRepository?: AccountRepository;
  readonly operatorGrantReader?: OperatorGrantReader;
  readonly regionPreferenceRepository?: RegionPreferenceRepository;
  readonly resultSeenCursorStore?: ResultSeenCursorReader & ResultSeenCursorStore;
  readonly contactRepository?: ContactRepository;
  readonly readinessReader?: ReadinessReader;
  readonly accountPassStore?: AccountPassStore;
  readonly accountPassReader?: AccountPassReader;
  readonly noticeSeatReader?: NoticeSeatReader;
  readonly marketSeatAdminStore?: MarketSeatAdminStore;
  readonly seatAssignmentStore?: SeatAssignmentStore;
  readonly operatorFirmReader?: OperatorFirmReader;
  readonly collectionMonitorReader?: CollectionMonitorReader;
  readonly businessAreaReader?: BusinessAreaReader;
  readonly bidBoardFacetReader?: BidBoardFacetReader;
  readonly bidBoardArrivalReader?: BidBoardArrivalReader;
  readonly bidBoardItemHistoryReader?: BidBoardItemHistoryReader;
  readonly operatorCustomerReader?: OperatorCustomerReader;
  readonly operatorTaskReader?: OperatorTaskReader;
  readonly passTaskReader?: PassTaskReader;
  readonly operatorRecentFirmStore?: OperatorRecentFirmStore;
  readonly learnedPickReader?: LearnedPickFirmsReader;
  readonly valueCheckScoreReader?: ValueCheckScoreReader;
  readonly learnedPickDesignationStore?: LearnedPickDesignationStore;
  readonly connection?: ManagedDatabase;
  readonly sessionAuthenticator?: SessionAuthenticator | null;
  readonly testOnlyImports?: readonly Type[];
}
