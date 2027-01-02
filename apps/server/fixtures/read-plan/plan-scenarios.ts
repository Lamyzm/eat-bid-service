/**
 * @module 책임: 화면 조회 reader마다 운영 요청과 같은 모양의 호출 하나를 적어, 계획 검사가 그 reader가 보내는 SQL 전부를
 * 가로채게 한다(#375).
 *
 * 시나리오의 `reader`는 waiver를 다는 파일이다. 질의 조립이 다른 파일에 있어도 계획 판정의 주인은 port를 구현한 reader다.
 * 새 reader를 만들면 여기에 한 줄을 더해야 하고, 더하지 않으면 적용 범위 시험이 실패한다.
 */
import type { drizzle } from "drizzle-orm/postgres-js";
import { maxOrganizationHistoryRounds, openingDayListSpanDays } from "@eatbid/contracts";
import { baseRelativeBidRate, bidRate, canonicalDecimal, krw, Temporal } from "@eatbid/domain";

import type { UnitOfWork } from "../../src/platform/database/unit-of-work";
import { DrizzleAccountRepository } from "../../src/modules/account/infrastructure/drizzle/drizzle-account-repository";
import { DrizzleOperatorCustomerReader } from "../../src/modules/account/infrastructure/drizzle/drizzle-operator-customer-reader";
import { DrizzleReadinessReader } from "../../src/modules/account/infrastructure/drizzle/drizzle-readiness-reader";
import { DrizzleOperatorGrantReader } from "../../src/modules/account/infrastructure/drizzle/drizzle-operator-grant-reader";
import { DrizzleOperatorFirmSalesStore } from "../../src/modules/account/infrastructure/drizzle/drizzle-operator-firm-sales-store";
import { DrizzleOperatorTaskReader } from "../../src/modules/account/infrastructure/drizzle/drizzle-operator-task-reader";
import { DrizzleFirmCallReader } from "../../src/modules/account/operator-firm-call/infrastructure/drizzle/drizzle-firm-call-reader";
import { DrizzleRecordHolderReader } from "../../src/modules/account/firm-record/infrastructure/drizzle/drizzle-record-holder-reader";
import { DrizzleFirmValueComparisonReader } from "../../src/modules/account/shared/firm-value-comparison/infrastructure/drizzle/drizzle-firm-value-comparison-reader";
import { DrizzleTrialAccountReader } from "../../src/modules/account/operator-trial-account/infrastructure/drizzle/drizzle-trial-account-reader";
import { DrizzleSplitWorkspaceReader } from "../../src/modules/procurement/past-split-warmup/infrastructure/drizzle/drizzle-split-workspace-reader";
import { pastListsQuery, pastNoticesQuery } from "../../src/modules/procurement/shared/value-split/infrastructure/drizzle/drizzle-past-notice-reader";
import {
  firmBidMonthsQuery,
  ticketListsQuery,
  ticketNoticesQuery,
  ticketOpeningsQuery,
} from "../../src/modules/procurement/shared/value-split/infrastructure/drizzle/ticket-fact-queries";
import {
  firstTicketQuery,
  numberProfilesQuery,
  storedTicketsQuery,
  ticketStateQuery,
} from "../../src/modules/procurement/shared/value-split/infrastructure/drizzle/ticket-queries";
import { DrizzleValueOrderReader } from "../../src/modules/procurement/value-order/infrastructure/drizzle/drizzle-value-order-reader";
import { DrizzleRegisteredBusinessReader } from "../../src/modules/account/infrastructure/drizzle/drizzle-registered-business-reader";
import { DrizzlePassTaskReader } from "../../src/modules/entitlement/infrastructure/drizzle/drizzle-pass-task-reader";
import { DrizzleNoticeSeatReader } from "../../src/modules/entitlement/shared/notice-seats/infrastructure/drizzle/drizzle-notice-seat-reader";
import { DrizzleSeatAssignmentStore } from "../../src/modules/entitlement/infrastructure/drizzle/drizzle-seat-assignment-store";
import { auctionId } from "../../src/modules/procurement/domain/auction-id";
import { organizationId } from "../../src/modules/procurement/domain/organization-id";
import { DrizzleAnalysisDistributionReader } from "../../src/modules/procurement/infrastructure/drizzle/drizzle-analysis-distribution-reader";
import { DrizzleAnalysisHistoryReader } from "../../src/modules/procurement/infrastructure/drizzle/drizzle-analysis-history-reader";
import { DrizzleAnalysisTimeSeriesReader } from "../../src/modules/procurement/infrastructure/drizzle/drizzle-analysis-time-series-reader";
import { DrizzleAreaAnalysisReader } from "../../src/modules/procurement/infrastructure/drizzle/drizzle-area-analysis-reader";
import { DrizzleAuctionLedgerReader } from "../../src/modules/procurement/infrastructure/drizzle/drizzle-auction-ledger-reader";
import { DrizzleAuctionReader } from "../../src/modules/procurement/infrastructure/drizzle/drizzle-auction-reader";
import { DrizzleAuctionRosterReader } from "../../src/modules/procurement/infrastructure/drizzle/drizzle-auction-roster-reader";
import { DrizzleBidReviewReader } from "../../src/modules/procurement/infrastructure/drizzle/drizzle-bid-review-reader";
import { DrizzleAreaAwardsReader } from "../../src/modules/procurement/infrastructure/drizzle/drizzle-area-awards-reader";
import { AREA_DISTRIBUTION_EDGES } from "../../src/modules/procurement/application/area-market-figure";
import { DrizzleAreaMarketReader } from "../../src/modules/procurement/infrastructure/drizzle/drizzle-area-market-reader";
import { kstDate, kstDateOf } from "../../src/modules/procurement/domain/kst-day";
import {
  awardPointCountsQuery,
  awardPointsQuery,
  DrizzleAwardPointsReader,
} from "../../src/modules/procurement/infrastructure/drizzle/drizzle-award-points-reader";
import {
  DrizzleNationalAwardPointsReader,
  nationalAwardPointsQuery,
} from "../../src/modules/procurement/infrastructure/drizzle/drizzle-national-award-points-reader";
import {
  DrizzleOrganizationDetailReader,
  organizationBiddersQuery,
} from "../../src/modules/procurement/infrastructure/drizzle/drizzle-organization-detail-reader";
import { DrizzleFirmDetailReader } from "../../src/modules/procurement/infrastructure/drizzle/drizzle-firm-detail-reader";
import type { FirmRoundSource } from "../../src/modules/procurement/shared/firm-round/application/firm-round-source";
import { DrizzleHeadSearchReader } from "../../src/modules/procurement/infrastructure/drizzle/drizzle-head-search-reader";
import { organizationDirectoryQuery } from "../../src/modules/procurement/infrastructure/drizzle/head-search-queries";
import {
  firmBidsQuery,
  firmBundlesQuery,
  firmHeadFactsQuery,
  firmMainAreasQuery,
  firmProfileFactsQuery,
  firmSearchQuery,
} from "../../src/modules/procurement/infrastructure/drizzle/firm-detail-queries";
import { DrizzleMyAuctionLedgerReader } from "../../src/modules/procurement/infrastructure/drizzle/drizzle-my-auction-ledger-reader";
import { DrizzleEligibilityAreaReader } from "../../src/modules/procurement/infrastructure/drizzle/drizzle-eligibility-area-reader";
import { eligibilityAreaYearCountsQuery } from "../../src/modules/procurement/infrastructure/drizzle/eligibility-area-sql";
import { DrizzleResultPeriodReader } from "../../src/modules/procurement/infrastructure/drizzle/drizzle-result-period-reader";
import { DrizzleSupplierPartyLabelReader } from "../../src/modules/procurement/infrastructure/drizzle/drizzle-supplier-party-label-reader";
import { DrizzleMyHomeReader } from "../../src/modules/procurement/infrastructure/drizzle/drizzle-my-home-reader";
import { DrizzleFloorLineReader } from "../../src/modules/procurement/infrastructure/drizzle/drizzle-floor-line-reader";
import { DrizzleItemCellReader } from "../../src/modules/procurement/auction-item-cells/infrastructure/drizzle/drizzle-item-cell-reader";
import { DrizzleOrganizationOwnBidReader } from "../../src/modules/procurement/organization-detail/infrastructure/drizzle/drizzle-organization-own-bid-reader";
import { DrizzleOrganizationRoundHistoryReader } from "../../src/modules/procurement/organization-detail/infrastructure/drizzle/drizzle-organization-round-history-reader";
import { DrizzleOrganizationRoundReader } from "../../src/modules/procurement/organization-detail/infrastructure/drizzle/drizzle-organization-round-reader";
import { DrizzleAuctionRosterBundleReader } from "../../src/modules/procurement/auction-roster/infrastructure/drizzle/drizzle-auction-roster-bundle-reader";
import { DrizzleAuctionDrawReader } from "../../src/modules/procurement/auction-roster/infrastructure/drizzle/drizzle-auction-draw-reader";
import { DrizzleOpeningDayReader } from "../../src/modules/procurement/opening-day/infrastructure/drizzle/drizzle-opening-day-reader";
import { DrizzleOpeningDayListReader } from "../../src/modules/procurement/opening-day/infrastructure/drizzle/drizzle-opening-day-list-reader";
import { DrizzleOwnSubmissionReader } from "../../src/modules/procurement/opening-day/infrastructure/drizzle/drizzle-own-submission-reader";
import { DrizzleAnalysisOptionReader } from "../../src/modules/procurement/analysis/infrastructure/drizzle/drizzle-analysis-option-reader";
import { DrizzleAnalysisMonthlyReader } from "../../src/modules/procurement/analysis/infrastructure/drizzle/drizzle-analysis-monthly-reader";
import { DrizzleBeforeOpeningFactReader } from "../../src/modules/procurement/auction-detail/infrastructure/drizzle/drizzle-before-opening-fact-reader";
import { DrizzleAuctionItemReadingReader } from "../../src/modules/procurement/open-auctions/infrastructure/drizzle/drizzle-auction-item-reading-reader";
import { DrizzleAuctionRebidReader } from "../../src/modules/procurement/open-auctions/infrastructure/drizzle/drizzle-auction-rebid-reader";
import { DrizzleResultAuctionLabelReader } from "../../src/modules/procurement/result-auctions/infrastructure/drizzle/drizzle-result-auction-label-reader";
import { DrizzleLearnedPickReader } from "../../src/modules/procurement/infrastructure/drizzle/drizzle-learned-pick-reader";
import { DrizzleMarketRoundReader } from "../../src/modules/procurement/infrastructure/drizzle/drizzle-market-round-reader";
import { DrizzleSegmentMarketReader } from "../../src/modules/procurement/infrastructure/drizzle/drizzle-segment-market-reader";
import { DrizzleMorningHabitReader } from "../../src/modules/procurement/infrastructure/drizzle/drizzle-morning-habit-reader";
import { DrizzleMyFloorBidReader } from "../../src/modules/procurement/infrastructure/drizzle/drizzle-my-floor-bid-reader";
import { DrizzleOpenAuctionFilterCountsReader } from "../../src/modules/procurement/infrastructure/drizzle/drizzle-open-auction-filter-counts-reader";
import { DrizzleOpenAuctionReader } from "../../src/modules/procurement/infrastructure/drizzle/drizzle-open-auction-reader";
import { DrizzleOpenAuctionSummaryReader } from "../../src/modules/procurement/infrastructure/drizzle/drizzle-open-auction-summary-reader";
import { ENTERED_AUCTION_LIMIT, ENTERED_OBSERVATION_DAYS } from "../../src/modules/procurement/notice-board/application/list-my-entered-auctions";
import { recentBidAreasQuery } from "../../src/modules/procurement/notice-board/infrastructure/drizzle/drizzle-recent-bid-area-reader";
import { enteredAuctionsQuery } from "../../src/modules/procurement/notice-board/infrastructure/drizzle/drizzle-entered-auction-reader";
import { bidHistoryTallyQuery } from "../../src/modules/procurement/bid-history-summary/infrastructure/drizzle/drizzle-bid-history-reader";
import { closedNoticesQuery } from "../../src/modules/procurement/panel-notice/infrastructure/drizzle/drizzle-closed-notice-reader";
import { DrizzleOperatorFirmReader } from "../../src/modules/procurement/infrastructure/drizzle/drizzle-operator-firm-reader";
import { DrizzleSharedCustomerReader } from "../../src/modules/procurement/infrastructure/drizzle/drizzle-shared-customer-reader";
import { closestNextRankQuery } from "../../src/modules/procurement/shared/firm-period/infrastructure/drizzle/closest-next-rank-query";
import { monthCountsQuery } from "../../src/modules/procurement/shared/firm-period/infrastructure/drizzle/month-counts-query";
import { nextRanksQuery } from "../../src/modules/procurement/shared/firm-period/infrastructure/drizzle/next-ranks-query";
import { DrizzleFirmPeriodReader, firmPeriodQuery } from "../../src/modules/procurement/shared/firm-period/infrastructure/drizzle/drizzle-firm-period-reader";
import { DrizzleValueCheckScoreReader } from "../../src/modules/procurement/infrastructure/drizzle/drizzle-value-check-score-reader";
import {
  DrizzleReplayValueReader,
  replayRoundsQuery,
} from "../../src/modules/procurement/infrastructure/drizzle/drizzle-replay-value-reader";
import { DrizzleReplayAuctionFactReader } from "../../src/modules/procurement/infrastructure/drizzle/drizzle-replay-auction-fact-reader";
import { DrizzleNationalRuleRoundReader } from "../../src/modules/procurement/infrastructure/drizzle/drizzle-national-rule-round-reader";
import {
  businessAreaQuery,
  DrizzleBusinessAreaReader,
} from "../../src/modules/procurement/infrastructure/drizzle/drizzle-business-area-reader";
import { arrivalRowsQuery, DrizzleBidBoardArrivalReader } from "../../src/modules/procurement/infrastructure/drizzle/drizzle-bid-board-arrival-reader";
import { DrizzleBidBoardFacetReader } from "../../src/modules/procurement/infrastructure/drizzle/drizzle-bid-board-facet-reader";
import { DrizzleBidBoardItemHistoryReader } from "../../src/modules/procurement/infrastructure/drizzle/drizzle-bid-board-item-history-reader";
import { boardQuery, BOARD_FLOOR_RATES, dueClosesBefore } from "../../src/modules/procurement/application/open-board-listing";
import { DrizzleOwnBidReader } from "../../src/modules/procurement/infrastructure/drizzle/drizzle-own-bid-reader";
import { DrizzleCollectionMonitorReader } from "../../src/modules/operations/infrastructure/drizzle/drizzle-collection-monitor-reader";
import { DrizzleIntakeStatusReader } from "../../src/modules/operations/infrastructure/drizzle/drizzle-intake-status-reader";
import { DrizzleIntakeTodayReader } from "../../src/modules/operations/infrastructure/drizzle/drizzle-intake-today-reader";
import { DrizzleNationalBoardReader } from "../../src/modules/operations/national-board/infrastructure/drizzle/drizzle-national-board-reader";
import { DrizzleCodeReader } from "../../src/modules/reference/infrastructure/drizzle/drizzle-code-reader";
import type { PlanSamples } from "./plan-samples";

export interface ScenarioContext {
  readonly database: ReturnType<typeof drizzle>;
  readonly unitOfWork: UnitOfWork;
  readonly samples: PlanSamples;
}

export interface PlanScenario {
  /** 저장소 루트 기준 reader 파일 경로. waiver가 사는 곳이다. */
  readonly reader: string;
  readonly name: string;
  run(context: ScenarioContext): Promise<unknown>;
}

const drizzleDir = "apps/server/src/modules/procurement/infrastructure/drizzle";
const procurement = (file: string): string => `${drizzleDir}/${file}`;
/** 기능 폴더로 옮긴 reader다(ADR 0131). */
const procurementFeature = (feature: string, file: string): string =>
  `apps/server/src/modules/procurement/${feature}/infrastructure/drizzle/${file}`;

/** 화면 창은 표본 회차의 개찰 시각에서 거꾸로 잰다. 운영의 "오늘"과 같은 자리다. */
function windowBefore(samples: PlanSamples, days: number) {
  const openedBefore = samples.anchor.add({ hours: 24 });
  return { openedFrom: openedBefore.subtract({ hours: 24 * days }), openedBefore };
}

/**
 * 업체 회차의 근거다. 표본 DB에는 활성 업체 회차 mart build가 없어 build id를 직접 정하고, 표본 기관의 최근 공고를 build 뒤에 수집한 것으로 넘긴다. 그래야 build와
 * core를 합쳐 읽는 문장의 계획을 본다(#936, ADR 0141).
 */
function firmRoundsSample(samples: PlanSamples): FirmRoundSource {
  return {
    buildId: 1n,
    publicationsAfterBuild: 1,
    resultsThrough: samples.anchor,
    collected: {
      auctionAttemptIds: `{${[...new Set([samples.auctionAttemptId, ...samples.recentOrganizationAttemptIds])].join(",")}}`,
      openedFrom: windowBefore(samples, 30).openedFrom.toString(),
      openedThrough: samples.anchor.add({ hours: 24 }).toString(),
    },
  };
}

function floorRateOf(samples: PlanSamples) {
  return bidRate(canonicalDecimal(samples.floorRate, 3));
}

function floorRateMilli(samples: PlanSamples): bigint {
  return BigInt(samples.floorRate.replace(".", ""));
}

function cohort(samples: PlanSamples) {
  const { openedFrom, openedBefore } = windowBefore(samples, 90);
  return {
    targetOrganizationId: organizationId(samples.organizationId),
    excludeAttemptId: null,
    from: openedFrom,
    before: openedBefore,
    dateBasis: "opened",
    floorRateMilli: floorRateMilli(samples),
    awardMethodCodeValueId: samples.awardMethodCodeValueId,
    listCountMin: null,
    listCountMax: null,
    itemFilter: { kind: "all" },
    overlayOrganizationIds: [],
    comparisonScope: { kind: "national" },
    rateBasis: "assessment",
    baseAmountRange: null,
  } as const;
}

function openFilters(samples: PlanSamples) {
  return {
    sidoCodeValueId: samples.sidoCodeValueId,
    sigunguCodeValueIds: [samples.sigunguCodeValueId],
    itemAtoms: null,
    searchText: null,
    baseAmountMin: null,
    baseAmountMax: null,
  } as const;
}

/** 열린 공고 화면은 지금 열려 있는 공고를 본다. 표본 회차 개찰 전날을 "지금"으로 둔다. */
function openAsOf(samples: PlanSamples): Temporal.Instant {
  return samples.anchor.subtract({ hours: 24 });
}

export const planScenarios: readonly PlanScenario[] = [
  {
    reader: procurement("drizzle-auction-reader.ts"),
    name: "공고 상세",
    run: ({ database, samples }) => new DrizzleAuctionReader(database).findById(auctionId(samples.auctionAttemptId)),
  },
  {
    reader: procurement("drizzle-auction-roster-reader.ts"),
    name: "공고 명단",
    run: ({ database, samples }) =>
      new DrizzleAuctionRosterReader(database).find({ auctionId: auctionId(samples.auctionAttemptId), revisionId: null }),
  },
  {
    reader: procurementFeature("auction-item-cells", "drizzle-item-cell-reader.ts"),
    name: "공고 상세 — 비슷한 공고(학교 12달·같은 지역 석 달 품목 칸)",
    run: async ({ database, samples }) => {
      const reader = new DrizzleItemCellReader(database);
      await reader.findAnchor(samples.auctionAttemptId);
      const cells = windowBefore(samples, 90);
      await reader.tally({
        from: cells.openedFrom,
        before: cells.openedBefore,
        floorRate: floorRateOf(samples),
        areaCodeValueId: samples.eligibilityAreaCodeValueId,
      });
      const school = windowBefore(samples, 365);
      await reader.tallyOrganization({
        organizationId: samples.organizationId,
        from: school.openedFrom,
        before: school.openedBefore,
        earlierThan: samples.anchor,
      });
      await reader.activeLineage();
    },
  },
  {
    reader: procurement("drizzle-auction-ledger-reader.ts"),
    name: "장부 — 업체 회차와 기관 회차",
    run: ({ unitOfWork, samples }) => unitOfWork.run(async (snapshot) => {
      const reader = new DrizzleAuctionLedgerReader();
      const window = windowBefore(samples, 365);
      await reader.roundSummaryBasis(snapshot);
      await reader.findBySupplier(snapshot, { ...window, supplierPartyId: samples.supplierPartyId });
      await reader.findByOrganization(snapshot, {
        ...window,
        organizationId: samples.organizationId,
        supplierPartyIds: [samples.supplierPartyId],
        withWinner: true,
      });
      await reader.organizationExists(snapshot, samples.organizationId);
      await reader.listPassPeriods(snapshot, samples.workspaceId);
    }),
  },
  {
    reader: procurement("drizzle-result-period-reader.ts"),
    name: "결과 — 2017년 12월부터 기간 집계",
    // 결과 화면 기간 단추의 전체 기간이다. 표본 업체의 2017년 12월부터 지금까지 넣은 공고를 한 문장으로 센다(#1174).
    run: ({ unitOfWork, samples }) => unitOfWork.run((snapshot) => new DrizzleResultPeriodReader().findRosterResultFacts(snapshot, {
      openedFrom: Temporal.Instant.from("2017-11-30T15:00:00Z"),
      openedBefore: samples.anchor.add({ hours: 24 }),
      supplierPartyIds: [samples.supplierPartyId],
    })),
  },
  {
    reader: procurement("drizzle-result-period-reader.ts"),
    name: "낙찰 업체 순위 — 12달 낙찰 업체 후보",
    // 홈 `낙찰 1위 업체`가 읽는 창이다. 결정 없는 회차만 명단을 한 번 더 찾는 낙찰 업체 후보 lateral을 함께 잰다(#1242).
    run: ({ unitOfWork, samples }) => unitOfWork.run((snapshot) => new DrizzleResultPeriodReader().findRosterResultFacts(snapshot, {
      ...windowBefore(samples, 365),
      supplierPartyIds: [samples.supplierPartyId],
      withWinner: true,
    })),
  },
  {
    reader: procurementFeature("result-auctions", "drizzle-result-auction-label-reader.ts"),
    name: "결과 공고 목록 — 찾기의 이름 칸",
    // 찾기는 기간 전체 공고의 이름 칸을 읽는다. 표본 업체가 2017년 12월부터 넣은 공고 id 전부로 잰다(#1244).
    run: ({ unitOfWork, samples }) => unitOfWork.run(async (snapshot) => {
      const facts = await new DrizzleResultPeriodReader().findRosterResultFacts(snapshot, {
        openedFrom: Temporal.Instant.from("2017-11-30T15:00:00Z"),
        openedBefore: samples.anchor.add({ hours: 24 }),
        supplierPartyIds: [samples.supplierPartyId],
      });
      return new DrizzleResultAuctionLabelReader().findLabels(snapshot, [...new Set(facts.map((fact) => fact.auctionAttemptId))]);
    }),
  },
  {
    reader: procurement("drizzle-supplier-party-label-reader.ts"),
    name: "낙찰 업체 순위 — 업체 이름",
    // 순위가 보일 업체의 이름만 읽는다. 표본 업체 하나로 업체 이름 SQL(가장 나중 관측 라벨)을 잰다(#1242).
    run: ({ unitOfWork, samples }) => unitOfWork.run((snapshot) => new DrizzleSupplierPartyLabelReader().findLabels(snapshot, [samples.supplierPartyId])),
  },
  {
    reader: procurement("drizzle-my-home-reader.ts"),
    name: "홈 — 증거 기간과 이번 달 줄",
    // 홈이 읽는 창은 이번 달 앞 넉 달 첫날부터 지금까지다. 다섯 달을 넉넉히 잡아 표본 업체의 줄을 한 문장으로 읽는다(#1178).
    run: ({ unitOfWork, samples }) => unitOfWork.run((snapshot) => new DrizzleMyHomeReader().findRosterFacts(snapshot, {
      ...windowBefore(samples, 155),
      supplierPartyIds: [samples.supplierPartyId],
    })),
  },
  {
    reader: procurement("drizzle-my-home-reader.ts"),
    name: "홈 — 최근 1년에 넣은 공고가 가장 많은 시도",
    run: ({ unitOfWork, samples }) => unitOfWork.run((snapshot) => new DrizzleMyHomeReader().findTopSido(snapshot, {
      ...windowBefore(samples, 365),
      supplierPartyIds: [samples.supplierPartyId],
    })),
  },
  {
    reader: procurement("drizzle-my-home-reader.ts"),
    name: "홈 — 오늘 개찰하는 내 공고의 마감 시각",
    run: ({ unitOfWork, samples }) => unitOfWork.run((snapshot) => new DrizzleMyHomeReader().findClosings(snapshot, [samples.auctionAttemptId])),
  },
  {
    reader: procurement("drizzle-my-auction-ledger-reader.ts"),
    name: "결과 — 계정 단위 장부·달 칩",
    // 표본 작업공간에 사업장이 없을 수 있어 사업장 번호는 1로 둔다.
    run: async ({ unitOfWork, samples }) => {
      const reader = new DrizzleMyAuctionLedgerReader();
      const month = windowBefore(samples, 31);
      const parties = { supplierPartyIds: [samples.supplierPartyId], registeredBusinessIds: [1n] };
      await unitOfWork.run(async (snapshot) => {
        await reader.findRosterFacts(snapshot, { ...month, supplierPartyIds: parties.supplierPartyIds });
        await reader.findObservedRounds(snapshot, { ...month, registeredBusinessIds: parties.registeredBusinessIds });
        await reader.listMonthKeys(snapshot, { ...windowBefore(samples, 365), ...parties });
      });
    },
  },
  {
    reader: procurement("drizzle-area-awards-reader.ts"),
    name: "결과 — 내 지역 다른 공고",
    run: ({ unitOfWork, samples }) => unitOfWork.run(async (snapshot) => {
      const reader = new DrizzleAreaAwardsReader();
      const areaIds = [samples.eligibilityAreaCodeValueId];
      const rounds = await reader.findRounds(snapshot, {
        ...windowBefore(samples, 30),
        areaIds,
        supplierPartyIds: [samples.supplierPartyId],
        registeredBusinessIds: [1n],
      });
      await reader.findRoundAreas(snapshot, [samples.auctionAttemptId, ...rounds.slice(0, 29).map((row) => row.round.auctionAttemptId)]);
      await reader.findAreaUse(snapshot, { areaIds, usedSince: samples.anchor.subtract({ hours: 24 * 90 }) });
    }),
  },
  {
    reader: procurement("drizzle-award-points-reader.ts"),
    name: "공고 상세 — 이 지역 낙찰 점·조건 칸 건수",
    run: async ({ database, samples }) => {
      const reader = new DrizzleAwardPointsReader(database);
      const query = {
        scope: { kind: "area", areaCodeValueId: samples.eligibilityAreaCodeValueId },
        period: "12m",
        floorRate: { value: floorRateOf(samples), applied: true },
        baseAmount: {
          value: { min: krw(canonicalDecimal("10000000.00", 2)), max: krw(canonicalDecimal("40000000.00", 2)) },
          applied: true,
        },
        limit: 5000,
      } as const;
      await reader.read(query);
      // 표본 DB에 활성 지역 mart build가 없어도 두 문장의 계획을 보게 build id를 직접 넘긴다.
      await database.execute(awardPointCountsQuery(1n, query));
      await database.execute(awardPointsQuery(1n, query));
      // 학교 상세는 같은 문장을 기관 범위(회차 번호를 PK로 짚음)로 쓴다(#933).
      const organization = { ...query, scope: { kind: "organization", organizationId: samples.organizationId } } as const;
      await reader.read(organization);
      await database.execute(awardPointCountsQuery(1n, organization, [samples.auctionAttemptId]));
      await database.execute(awardPointsQuery(1n, organization, [samples.auctionAttemptId]));
    },
  },
  {
    reader: procurement("drizzle-national-award-points-reader.ts"),
    name: "점 그림 — 전국 낙찰 옅은 점·품목 칸 건수·달별 가운데",
    run: async ({ database, samples }) => {
      const reader = new DrizzleNationalAwardPointsReader(database);
      const national = {
        period: "12m",
        areaCodeValueIds: null,
        itemFilter: { kind: "cells", atoms: ["육류"], unrestricted: true },
        monthly: true,
        limit: 20_000,
      } as const;
      await reader.read(national);
      // 표본 DB에 활성 지역 mart build가 없어도 문장의 계획을 보게 build id를 직접 넘긴다. 지역 거름은 지역 색인을 탄다.
      await database.execute(nationalAwardPointsQuery(1n, national));
      await database.execute(nationalAwardPointsQuery(1n, { ...national, areaCodeValueIds: [samples.eligibilityAreaCodeValueId] }));
    },
  },
  {
    reader: procurement("drizzle-firm-detail-reader.ts"),
    name: "업체 상세·업체 찾기 — 머리·묶음·요약·넣은 공고·주로 낸 지역·이름 검색",
    run: async ({ database, samples }) => {
      const reader = new DrizzleFirmDetailReader(database);
      const range = { openedFrom: samples.anchor.subtract({ hours: 24 * 366 }), openedBefore: samples.anchor };
      const rounds = firmRoundsSample(samples);
      const scope = { rounds, supplierPartyId: samples.supplierPartyId, range, awardMethodId: null, floorRate: null };
      await reader.readHead(samples.supplierPartyId);
      await database.execute(firmHeadFactsQuery(rounds, samples.supplierPartyId));
      await database.execute(firmBundlesQuery(rounds, samples.supplierPartyId, range, 30));
      await database.execute(firmProfileFactsQuery(scope, range.openedFrom.toString(), 5));
      await database.execute(firmMainAreasQuery({
        firmBuildId: 1n, areaBuildId: 1n, supplierPartyIds: [samples.supplierPartyId], range, minimumAuctions: 5, minimumShare: 0.9,
      }));
      await database.execute(firmBidsQuery({ ...scope, awardedOnly: false, organizationId: null, afterAuctionAttemptId: null, limit: 21 }));
      await database.execute(firmSearchQuery({
        text: "축산", afterSupplierPartyId: null, limit: 101, rounds, recentRange: range, labelSince: range.openedFrom,
      }));
    },
  },
  {
    reader: procurement("drizzle-head-search-reader.ts"),
    name: "머리 찾기 — 활성 build·기관 목록·열린 공고 번호",
    run: async ({ database, samples }) => {
      const reader = new DrizzleHeadSearchReader(database);
      await reader.readActiveDirectoryBuildId();
      // 표본 DB에 활성 회차 요약 build가 없어도 기관 목록 문장의 계획을 보게 build id를 직접 넘긴다(#938).
      await database.execute(organizationDirectoryQuery(1n));
      await reader.findOpenAuctionsByBidNumber("706941", samples.anchor, 5);
    },
  },
  {
    reader: procurement("drizzle-organization-detail-reader.ts"),
    name: "학교 상세 — 머리·요약·참가제한지역·자주 넣는 업체(24달·품목·하한 나눔)",
    run: async ({ database, samples }) => {
      const reader = new DrizzleOrganizationDetailReader(database);
      const range = { openedFrom: samples.anchor.subtract({ hours: 24 * 731 }), openedBefore: samples.anchor };
      const itemFilter = { kind: "atoms", atoms: ["육류"], unknown: true } as const;
      await reader.readProfile({ organizationId: samples.organizationId, range });
      await reader.readBidders({ organizationId: samples.organizationId, range, limit: 1000, itemFilter, floorSplit: true });
      await database.execute(organizationBiddersQuery(firmRoundsSample(samples), samples.organizationId, range, 1000, { filter: itemFilter, roundSummaryBuildId: samples.roundSummaryBuildId ?? 1n }));
    },
  },
  {
    reader: procurementFeature("organization-detail", "drizzle-organization-round-reader.ts"),
    name: "공고 상세 — 학교 지난 회차 24달과 최근 12건 명단 점",
    run: ({ database, samples }) => new DrizzleOrganizationRoundReader(database).readRounds({
      organizationId: samples.organizationId,
      openedFrom: samples.anchor.subtract({ hours: 24 * 731 }),
      openedBefore: samples.anchor.add({ hours: 24 }),
      itemFilter: { kind: "atoms", atoms: ["육류"], unknown: false },
      // 화면이 부르는 꼴처럼 하한율을 걸지 않는다 — 거르면 읽는 회차가 줄어 계획이 가볍게 나온다.
      floorRate: null,
      around: null,
      limit: 200,
      pointsLimit: 12,
    }),
  },
  {
    reader: procurementFeature("organization-detail", "drizzle-organization-round-history-reader.ts"),
    name: "공고 상세 — 학교의 처음 회차부터 지금까지",
    run: ({ database, samples }) => new DrizzleOrganizationRoundHistoryReader(database).readHistory({
      organizationId: samples.organizationId,
      openedBefore: samples.anchor.add({ hours: 24 }),
      itemFilter: { kind: "all" },
      limit: maxOrganizationHistoryRounds,
    }),
  },
  {
    reader: procurementFeature("organization-detail", "drizzle-organization-own-bid-reader.ts"),
    name: "공고 상세 — 그 학교에 처음 회차부터 넣은 내 값",
    run: ({ unitOfWork, samples }) => unitOfWork.run((snapshot) => new DrizzleOrganizationOwnBidReader().readOwnBids(snapshot, {
      organizationId: samples.organizationId,
      openedBefore: samples.anchor.add({ hours: 24 }),
      supplierPartyIds: [samples.supplierPartyId],
      limit: maxOrganizationHistoryRounds,
    })),
  },
  {
    reader: procurementFeature("auction-roster", "drizzle-auction-roster-bundle-reader.ts"),
    name: "공고 상세 — 여러 공고 명단",
    run: ({ database, samples }) => new DrizzleAuctionRosterBundleReader(database).readRosters(samples.recentOrganizationAttemptIds),
  },
  {
    reader: procurementFeature("auction-roster", "drizzle-auction-draw-reader.ts"),
    name: "공고 상세 — 예비가격 추첨",
    run: ({ database, samples }) => new DrizzleAuctionDrawReader(database).findByRevision(samples.auctionRevisionId),
  },
  {
    reader: procurementFeature("opening-day", "drizzle-opening-day-reader.ts"),
    name: "개찰 하루 — 전국과 시도 하나",
    run: ({ unitOfWork, samples }) => unitOfWork.run(async (snapshot) => {
      const reader = new DrizzleOpeningDayReader();
      const day = windowBefore(samples, 1);
      await reader.find(snapshot, { ...day, sidoCodeValueId: null });
      await reader.find(snapshot, { ...day, sidoCodeValueId: samples.sidoCodeValueId });
    }),
  },
  {
    reader: procurementFeature("opening-day", "drizzle-opening-day-list-reader.ts"),
    name: "개찰일 목록 — 1년 전체와 내가 넣은 공고",
    run: ({ unitOfWork, samples }) => unitOfWork.run(async (snapshot) => {
      const reader = new DrizzleOpeningDayListReader();
      const window = { ...windowBefore(samples, openingDayListSpanDays), publishedThrough: samples.anchor };
      await reader.list(snapshot, window);
      await reader.listOwn(snapshot, { ...window, supplierPartyIds: [samples.supplierPartyId] });
    }),
  },
  {
    reader: procurementFeature("opening-day", "drizzle-own-submission-reader.ts"),
    name: "개찰 하루 — 내 사업장의 금액·순위와 낙찰 금액",
    run: ({ unitOfWork, samples }) => unitOfWork.run((snapshot) =>
      new DrizzleOwnSubmissionReader().find(snapshot, { ...windowBefore(samples, 1), supplierPartyIds: [samples.supplierPartyId] })),
  },
  {
    reader: procurement("drizzle-area-market-reader.ts"),
    name: "심화 분석 — 지역 요약·조건 칸·분포·표·전국·내 지역·내 성적",
    run: async ({ database, samples }) => {
      const reader = new DrizzleAreaMarketReader(database);
      await reader.activeBuild();
      // 표본 DB에 활성 지역 mart build가 없어도 문장마다 계획을 보게 build를 직접 만든다. 숫자는 보지 않는다.
      const day = kstDate("2026-11-30");
      const build = {
        lineage: {
          buildId: 1n, sourceReleaseId: "plan", calcVersion: "plan", computedAt: samples.anchor, coverage: null, regionScheme: null,
        },
        asOf: samples.anchor,
        bounds: { "12m": { fromKst: day, throughKst: day }, "6m": { fromKst: day, throughKst: day } },
      };
      const [area] = (await reader.findAreas([samples.eligibilityAreaCodeValueId])).values();
      if (area === undefined) return;
      const scope = {
        build,
        area,
        period: "12m",
        conditions: { awardMethodId: null, floorRate: floorRateOf(samples), itemId: null, baseAmountBand: null },
      } as const;
      await reader.numbers(scope);
      await reader.facetCounts(scope);
      await reader.distribution(scope, AREA_DISTRIBUTION_EDGES);
      await reader.organizations(scope, 5000);
      await reader.winners(scope, 5000);
      await reader.national(build, "12m", scope.conditions);
      await reader.catalog(samples.anchor);
      await reader.periodSummaries(build, "12m", [samples.eligibilityAreaCodeValueId]);
      await reader.openCounts([samples.eligibilityAreaCodeValueId], samples.anchor);
      await reader.partyBids(scope, [samples.supplierPartyId], 2000);
    },
  },
  {
    reader: procurement("drizzle-bid-review-reader.ts"),
    name: "성적 — 달 목록·회차·화면 장부",
    run: ({ unitOfWork, samples }) => unitOfWork.run(async (snapshot) => {
      const reader = new DrizzleBidReviewReader();
      const supplierPartyIds = [samples.supplierPartyId];
      await reader.listMonths(snapshot, { supplierPartyIds });
      await reader.findRounds(snapshot, { supplierPartyIds, ...windowBefore(samples, 31) });
      await reader.findLedger(snapshot, { workspaceId: samples.workspaceId, auctionAttemptIds: [samples.auctionAttemptId] });
    }),
  },
  {
    reader: procurement("drizzle-market-round-reader.ts"),
    name: "추천 — 시장 회차",
    run: ({ unitOfWork, samples }) => unitOfWork.run((snapshot) =>
      new DrizzleMarketRoundReader().findRounds(snapshot, {
        supplierPartyIds: [samples.supplierPartyId],
        floorRate: floorRateOf(samples),
        ...windowBefore(samples, 90),
      })),
  },
  {
    reader: procurement("drizzle-segment-market-reader.ts"),
    name: "값 모델 V6 — 업체 공고·전국 참여 수·대상 특징",
    run: ({ unitOfWork, samples }) => unitOfWork.run(async (snapshot) => {
      const reader = new DrizzleSegmentMarketReader();
      const window = { floorRate: floorRateOf(samples), ...windowBefore(samples, 90) };
      await reader.findFirmRounds(snapshot, { ...window, supplierPartyId: samples.supplierPartyId });
      await reader.findParticipation(snapshot, window);
      await reader.findTargets(snapshot, [samples.auctionAttemptId]);
    }),
  },
  {
    reader: procurement("drizzle-morning-habit-reader.ts"),
    name: "추천 — 아침 갱신",
    run: ({ unitOfWork, samples }) => unitOfWork.run(async (snapshot) => {
      const reader = new DrizzleMorningHabitReader();
      const query = { supplierPartyIds: [samples.supplierPartyId], floorRate: floorRateOf(samples), ...windowBefore(samples, 90) };
      await reader.findMarketRounds(snapshot, query);
      await reader.findFirmBids(snapshot, query);
    }),
  },
  {
    reader: procurement("drizzle-my-floor-bid-reader.ts"),
    name: "하한선 — 내 투찰과 내 지역",
    run: ({ unitOfWork, samples }) => unitOfWork.run(async (snapshot) => {
      const reader = new DrizzleMyFloorBidReader();
      const { openedFrom, openedBefore } = windowBefore(samples, 31);
      const window = { from: openedFrom, before: openedBefore, floorRateMilli: floorRateMilli(samples) };
      await reader.readBids(snapshot, { window, sigunguCodeValueId: samples.sigunguCodeValueId, supplierPartyIds: [samples.supplierPartyId] });
      await reader.readTopRegion(snapshot, { window, supplierPartyIds: [samples.supplierPartyId] });
    }),
  },
  {
    reader: procurement("drizzle-floor-line-reader.ts"),
    name: "하한선 — 지역 점·사다리·지역 목록",
    run: async ({ database, samples }) => {
      const reader = new DrizzleFloorLineReader(database);
      const { openedFrom, openedBefore } = windowBefore(samples, 31);
      const window = { from: openedFrom, before: openedBefore, floorRateMilli: floorRateMilli(samples) };
      await reader.activeLineage();
      await reader.regionLabel(samples.sigunguCodeValueId);
      await reader.readPoints(window, samples.sigunguCodeValueId);
      await reader.readLadders(window, samples.sigunguCodeValueId);
      await reader.readRegions(window);
    },
  },
  {
    reader: procurement("drizzle-own-bid-reader.ts"),
    name: "기관 분석 — 내 투찰",
    run: ({ unitOfWork, samples }) => unitOfWork.run((snapshot) =>
      new DrizzleOwnBidReader().read(snapshot, {
        supplierPartyId: samples.supplierPartyId,
        organizationId: organizationId(samples.organizationId),
        buildId: samples.roundSummaryBuildId ?? 0n,
        attempts: [{ attemptId: samples.auctionAttemptId, revisionId: samples.auctionRevisionId }],
      })),
  },
  {
    reader: procurement("drizzle-area-analysis-reader.ts"),
    name: "참가지역 분석",
    run: ({ unitOfWork, samples }) => unitOfWork.run(async (snapshot) => {
      const reader = new DrizzleAreaAnalysisReader();
      const window = windowBefore(samples, 90);
      const floorRate = floorRateOf(samples);
      await reader.findArea(snapshot, samples.eligibilityAreaCodeValueId);
      await reader.submittedAreas(snapshot, { ...window, supplierPartyId: samples.supplierPartyId, floorRate, limit: 10 });
      await reader.findFacts(snapshot, { ...window, eligibilityAreaId: samples.eligibilityAreaCodeValueId, floorRate });
      // 지역 둘러보기(#757): 견주기 지역 참여 수·시도 시군구 회차 수·마감 전 공고.
      await reader.participation(snapshot, { ...window, eligibilityAreaId: samples.eligibilityAreaCodeValueId, floorRate });
      await reader.sidoAreaCounts(snapshot, { ...window, sidoPrefix: "15", floorRate });
      await reader.openAuctions(snapshot, { eligibilityAreaId: samples.eligibilityAreaCodeValueId, floorRate, asOf: samples.anchor, limit: 50 });
    }),
  },
  {
    reader: procurement("drizzle-analysis-time-series-reader.ts"),
    name: "분석 — 시간축",
    run: async ({ database, samples }) => {
      const reader = new DrizzleAnalysisTimeSeriesReader(database);
      await reader.organizationExists(samples.organizationId);
      await reader.regionExists("eat:auction-location-sigungu", samples.sigunguCodeValueId);
      await reader.readTimeSeries({
        ...cohort(samples),
        timeResolution: "day",
        rateBinWidthMilli: 100n,
        targetPointLimit: 5_000,
        comparisonPointLimit: 2_000,
      });
    },
  },
  {
    reader: procurement("drizzle-analysis-distribution-reader.ts"),
    name: "분석 — 분포",
    // 공고 상세 첫 화면의 꼴이다 — 기초금액 대비 축 예순네 칸, 기초금액 비슷한 공고, 집단 요약(가운데 값·기준보다 낮은 수)(#1245).
    run: ({ database, samples }) => new DrizzleAnalysisDistributionReader(database).readDistribution({
      ...cohort(samples),
      rateBasis: "base",
      baseAmountRange: { min: krw(canonicalDecimal("10000000.00", 2)), max: krw(canonicalDecimal("40000000.00", 2)) },
      binFromMilli: floorRateMilli(samples) - 2_200n,
      binWidthMilli: 100n,
      binCount: 64,
      summary: { below: { basis: "base", rate: baseRelativeBidRate(canonicalDecimal("88.0000", 4)) } },
    }),
  },
  {
    reader: procurementFeature("auction-detail", "drizzle-before-opening-fact-reader.ts"),
    name: "공고 상세 — 개찰 전 칸의 마감 전 보인 값·넣은 금액·참여 수",
    run: async ({ database, samples }) => {
      const reader = new DrizzleBeforeOpeningFactReader(database);
      await reader.servedBefore({
        workspaceId: samples.workspaceId,
        auctionAttemptId: samples.auctionAttemptId,
        before: samples.anchor,
      });
      await reader.submittedAmounts({ registeredBusinessIds: [1n, 2n, 3n], auctionAttemptId: samples.auctionAttemptId });
      await reader.participationBefore({ auctionAttemptId: samples.auctionAttemptId, before: samples.anchor });
    },
  },
  {
    reader: procurementFeature("open-auctions", "drizzle-auction-rebid-reader.ts"),
    name: "공고 상세 — 재공고",
    run: ({ database, samples }) => new DrizzleAuctionRebidReader(database).findRebid(samples.auctionAttemptId),
  },
  {
    reader: procurementFeature("open-auctions", "drizzle-auction-item-reading-reader.ts"),
    name: "공고 상세 — 읽어 낸 품목",
    run: ({ database, samples }) => new DrizzleAuctionItemReadingReader(database).findItemReading(samples.auctionAttemptId),
  },
  {
    reader: procurementFeature("analysis", "drizzle-analysis-monthly-reader.ts"),
    name: "분석 — 달마다 값",
    // 공고 상세 지역 낙찰률을 펼친 꼴이다 — 기초금액 대비 축과 기초금액 비슷한 공고(#1245).
    run: ({ database, samples }) => new DrizzleAnalysisMonthlyReader(database).readMonthly({
      ...cohort(samples),
      rateBasis: "base",
      baseAmountRange: { min: krw(canonicalDecimal("10000000.00", 2)), max: krw(canonicalDecimal("40000000.00", 2)) },
    }),
  },
  {
    reader: procurement("drizzle-analysis-history-reader.ts"),
    name: "분석 — 이력 표",
    run: async ({ database, samples }) => {
      const reader = new DrizzleAnalysisHistoryReader(database);
      await reader.activeLineage(true);
      await reader.readPage({ ...cohort(samples), population: "target", buildId: samples.roundSummaryBuildId ?? 0n, cursorAttemptId: null, limit: 50 });
    },
  },
  {
    reader: procurement("drizzle-analysis-history-reader.ts"),
    name: "분석 — 이력(읽어 낸 품목으로도 거르기)",
    run: ({ database, samples }) => new DrizzleAnalysisHistoryReader(database).readPage({
      ...cohort(samples),
      itemFilter: { kind: "atoms", atoms: ["육류"], unknown: true, withReadings: true },
      population: "comparison",
      buildId: samples.roundSummaryBuildId ?? 0n,
      cursorAttemptId: null,
      limit: 50,
    }),
  },
  // 조건 막대의 판 셋이다(#1011). 판마다 따로 재야 한 판의 읽기가 다른 판에 묻히지 않는다.
  {
    reader: procurementFeature("analysis", "drizzle-analysis-option-reader.ts"),
    name: "분석 — 지역 선택지",
    run: ({ database, samples }) => new DrizzleAnalysisOptionReader(database).readRegionOptions({
      ...cohort(samples),
      sido: samples.sidoCodeValueId,
    }),
  },
  {
    reader: procurementFeature("analysis", "drizzle-analysis-option-reader.ts"),
    name: "분석 — 품목 선택지",
    run: ({ database, samples }) => new DrizzleAnalysisOptionReader(database).readItemOptions(cohort(samples)),
  },
  {
    reader: procurementFeature("analysis", "drizzle-analysis-option-reader.ts"),
    name: "분석 — 품목 선택지(읽어 낸 품목까지)",
    run: ({ database, samples }) => new DrizzleAnalysisOptionReader(database).readItemOptions({
      ...cohort(samples),
      itemFilter: { kind: "all", withReadings: true },
    }),
  },
  {
    reader: procurementFeature("analysis", "drizzle-analysis-option-reader.ts"),
    name: "분석 — 기관 선택지",
    run: ({ database, samples }) => new DrizzleAnalysisOptionReader(database).readOrganizationOptions({
      ...cohort(samples),
      organizationQuery: null,
      organizationLimit: 50,
    }),
  },
  {
    reader: procurement("drizzle-open-auction-reader.ts"),
    name: "열린 공고 목록",
    run: ({ database, samples }) => new DrizzleOpenAuctionReader(database).listOpen({
      asOf: openAsOf(samples),
      ...openFilters(samples),
      includeUnknownRegion: false,
      eligibilityAreaCodeValueIds: null,
      includeUnknownItem: false,
      onlyWithoutBids: false,
      closesWithinHours: null,
      closesOnKst: null,
      announcedOnKst: null,
      cursor: null,
      limit: 50,
    }),
  },
  {
    reader: procurement("drizzle-open-auction-summary-reader.ts"),
    name: "열린 공고 요약",
    run: ({ database, samples }) => new DrizzleOpenAuctionSummaryReader(database).summarizeOpen({
      asOf: openAsOf(samples),
      ...openFilters(samples),
      includeUnknownRegion: false,
      eligibilityAreaCodeValueIds: null,
      includeUnknownItem: false,
      calendarFrom: openAsOf(samples).toZonedDateTimeISO("Asia/Seoul").toPlainDate().toString(),
      calendarTo: samples.anchor.add({ hours: 24 * 14 }).toZonedDateTimeISO("Asia/Seoul").toPlainDate().toString(),
    }),
  },
  {
    reader: procurement("drizzle-open-auction-reader.ts"),
    name: "열린 공고 목록 — 넣을 공고 좁히기(하한율·재입찰·마감 시·지역 모름 빼기·낱말 찾기·개찰 시각·eaT 공고 id)",
    run: ({ database, samples }) => {
      const asOf = openAsOf(samples);
      return new DrizzleOpenAuctionReader(database).listOpen({
        asOf,
        ...openFilters(samples),
        sidoCodeValueId: null,
        sigunguCodeValueIds: null,
        searchText: "급식 식재료",
        searchWords: true,
        includeUnknownRegion: false,
        eligibilityAreaCodeValueIds: [samples.eligibilityAreaCodeValueId],
        excludeUnknownEligibility: true,
        includeUnknownItem: false,
        onlyWithoutBids: false,
        closesWithinHours: null,
        closesOnKst: asOf.toZonedDateTimeISO("Asia/Seoul").toPlainDate().toString(),
        closesHourKst: 10,
        announcedOnKst: null,
        floorRateFilter: "90",
        changeKindFilter: "rebid",
        includeOpensAt: true,
        includeExternalBidId: true,
        cursor: null,
        limit: 100,
      });
    },
  },
  {
    reader: procurement("drizzle-open-auction-reader.ts"),
    name: "열린 공고 목록 — 읽어 낸 품목으로도 거르고 줄에 싣기",
    run: ({ database, samples }) => new DrizzleOpenAuctionReader(database).listOpen({
      asOf: openAsOf(samples),
      ...openFilters(samples),
      sidoCodeValueId: null,
      sigunguCodeValueIds: null,
      itemAtoms: ["육류"],
      includeUnknownRegion: false,
      eligibilityAreaCodeValueIds: null,
      includeUnknownItem: true,
      withItemReadings: true,
      onlyWithoutBids: false,
      closesWithinHours: null,
      closesOnKst: null,
      announcedOnKst: null,
      cursor: null,
      limit: 100,
    }),
  },
  {
    reader: procurement("drizzle-open-auction-summary-reader.ts"),
    name: "열린 공고 요약 — 넣을 공고 칩·막대 수(facets, 전국 범위)",
    run: ({ database, samples }) => {
      const asOf = openAsOf(samples);
      const today = asOf.toZonedDateTimeISO("Asia/Seoul").toPlainDate().toString();
      return new DrizzleOpenAuctionSummaryReader(database).summarizeOpen({
        asOf,
        ...openFilters(samples),
        sidoCodeValueId: null,
        sigunguCodeValueIds: null,
        includeUnknownRegion: false,
        eligibilityAreaCodeValueIds: null,
        excludeUnknownEligibility: true,
        includeUnknownItem: false,
        calendarFrom: today,
        calendarTo: today,
        floorRateFilter: "90",
        // 화면이 읽어 낸 품목까지 세는 꼴이 더 무겁다(ADR 0138).
        withItemReadings: true,
        facets: { day: today, areaCodeValueIds: [samples.eligibilityAreaCodeValueId], areaWithSido: true },
      });
    },
  },
  {
    reader: procurement("drizzle-open-auction-filter-counts-reader.ts"),
    name: "열린 공고 필터 수",
    run: ({ database, samples }) => new DrizzleOpenAuctionFilterCountsReader(database).countForFilters({
      asOf: openAsOf(samples),
      eligibilityAreaCodeValueIds: null,
      current: { ...openFilters(samples), regionUnknownIncluded: false },
      saved: [{ ...openFilters(samples), regionUnknownIncluded: true }],
    }),
  },
  {
    reader: procurement("drizzle-eligibility-area-reader.ts"),
    name: "참가지역 목록·적용 범위 미리보기",
    run: async ({ database, samples }) => {
      const reader = new DrizzleEligibilityAreaReader(database);
      await reader.listAreas();
      await reader.previewCoverage({
        asOf: samples.anchor,
        windowStart: samples.anchor.subtract({ hours: 24 * 90 }),
        codeValueIds: [samples.eligibilityAreaCodeValueId],
      });
      // 합성 DB에는 활성 build가 없어 `yearCounts`가 계보 조회에서 끝난다. 줄을 읽는 SQL은 따로 돌린다.
      await database.execute(eligibilityAreaYearCountsQuery(1n));
    },
  },
  {
    reader: procurement("drizzle-learned-pick-reader.ts"),
    name: "학습 값",
    run: ({ database, samples }) =>
      new DrizzleLearnedPickReader(database).read({ supplierPartyId: samples.supplierPartyId, auctionAttemptIds: [samples.auctionAttemptId] }),
  },
  {
    reader: procurement("drizzle-operator-firm-reader.ts"),
    name: "운영자 업체 검색·둘러보기",
    run: async ({ database, samples }) => {
      const reader = new DrizzleOperatorFirmReader(database);
      await reader.search({ term: { kind: "name", text: "축산" }, labelSince: samples.anchor.subtract({ hours: 24 * 365 }), limit: 20 });
      await reader.read(samples.supplierPartyId, { floorRate: floorRateOf(samples), ...windowBefore(samples, 90) });
    },
  },
  {
    reader: procurement("drizzle-value-check-score-reader.ts"),
    name: "운영자 확인 대상 성적",
    // 확인 대상 번호는 표본에 없다. 활성 성적 build의 줄을 PK 앞 두 열로 찾는 모양만 같으면 되므로 첫 번호로 잰다.
    run: ({ database }) => new DrizzleValueCheckScoreReader(database).readActive(1n),
  },
  {
    reader: procurement("drizzle-replay-value-reader.ts"),
    name: "장부 다시 계산한 값",
    // 표본에 성적 build가 없으면 reader가 공고 줄 SQL을 부르지 않는다. 같은 문장을 첫 번호 build로 직접 잰다(PK 앞 세 열).
    run: async ({ database, samples }) => {
      await new DrizzleReplayValueReader(database, new DrizzleValueCheckScoreReader(database))
        .read({ supplierPartyIds: [samples.supplierPartyId], auctionAttemptIds: [samples.auctionAttemptId] });
      await database.execute(replayRoundsQuery(1n, [samples.supplierPartyId], [samples.auctionAttemptId]));
    },
  },
  {
    reader: procurement("drizzle-replay-auction-fact-reader.ts"),
    name: "상세 eatbid 줄 — 회차 사실",
    // 활성 회차 요약을 PK(build, 회차)로 읽는다. 상세가 이번 회차와 분석판 지난 회차를 함께 묻는 꼴이다(#1175).
    run: ({ unitOfWork, samples }) => unitOfWork.run((snapshot) => new DrizzleReplayAuctionFactReader().find(snapshot, [samples.auctionAttemptId])),
  },
  {
    reader: procurement("drizzle-national-rule-round-reader.ts"),
    name: "상세 방식별 지난 값 — 전국 규칙 명단",
    // 회차 요약 PK(build, 회차)로 개정본을 찾고 그 회차·개찰 시각의 명단 줄을 센다(#1197).
    run: ({ unitOfWork, samples }) => unitOfWork.run((snapshot) => new DrizzleNationalRuleRoundReader().find(snapshot, [samples.auctionAttemptId])),
  },
  {
    reader: procurement("drizzle-business-area-reader.ts"),
    name: "넣을 공고 — 사업장 지역",
    // 표본 작업공간에 등록 사업장이 없으면 read()는 지역 SQL을 부르지 않는다. 표본 업체 하나를 등록 사업장으로 세워 그 SQL을 직접 잰다.
    run: async ({ database, samples }) => {
      await new DrizzleBusinessAreaReader(database).read(samples.workspaceId, windowBefore(samples, 365));
      await database.execute(businessAreaQuery([1n], [samples.supplierPartyId], windowBefore(samples, 365)));
    },
  },
  {
    reader: "apps/server/src/modules/entitlement/shared/notice-seats/infrastructure/drizzle/drizzle-notice-seat-reader.ts",
    name: "넣을 공고·공고 상세·확장·목록 — 계정의 자리와 공고의 참가제한지역",
    run: async ({ database, samples }) => {
      const reader = new DrizzleNoticeSeatReader(database);
      await reader.readNotices({ workspaceId: samples.workspaceId, auctionAttemptIds: samples.recentOrganizationAttemptIds, at: samples.anchor });
      await reader.readCatalog(samples.workspaceId);
    },
  },
  {
    reader: procurementFeature("shared/value-split", "drizzle-ticket-store.ts"),
    name: "넣을 공고·공고 상세·확장 — 번호표",
    // 읽을 때마다 하는 조회 셋과, 새 번호를 정할 때만 하는 조회 둘이다(#1551, #1594). 같은 자리의 사업장 열 곳을 번호가 이어진 업체로 채운다.
    run: async ({ database, samples }) => {
      const auctionAttemptIds = samples.recentOrganizationAttemptIds;
      const supplierPartyIds = Array.from({ length: 10 }, (_, index) => samples.supplierPartyId + BigInt(index));
      await database.execute(ticketOpeningsQuery({ workspaceId: samples.workspaceId, auctionAttemptIds, at: samples.anchor }));
      await database.execute(numberProfilesQuery([samples.workspaceId]));
      await database.execute(ticketStateQuery({ auctionAttemptIds }));
      await database.execute(ticketListsQuery({ auctionAttemptIds, supplierPartyIds }));
      await database.execute(firmBidMonthsQuery({
        supplierPartyIds, ...windowBefore(samples, 365), areaIds: [samples.eligibilityAreaCodeValueId], itemIds: [],
      }));
    },
  },
  {
    reader: procurementFeature("shared/value-split", "drizzle-ticket-store.ts"),
    name: "홈·결과·장부 — 지난 공고에서 받은 번호와 차례를 정할 재료",
    // 결과 화면은 업체가 한 해에 넣은 공고를 한꺼번에 묻고, 차례를 정할 투찰은 그 앞 한 해까지 읽는다(#1571).
    run: async ({ database, samples }) => {
      const auctionAttemptIds = samples.supplierAttemptIds;
      const supplierPartyIds = Array.from({ length: 10 }, (_, index) => samples.supplierPartyId + BigInt(index));
      const businessNumbers = supplierPartyIds.map((_, index) => String(1_000_000_037 + index * 37));
      await database.execute(firstTicketQuery());
      await database.execute(storedTicketsQuery({ auctionAttemptIds, businessNumbers }));
      await database.execute(ticketNoticesQuery(auctionAttemptIds));
      await database.execute(firmBidMonthsQuery({
        supplierPartyIds, ...windowBefore(samples, 730), areaIds: [samples.eligibilityAreaCodeValueId], itemIds: [],
      }));
    },
  },
  {
    reader: procurementFeature("shared/value-split", "drizzle-past-notice-reader.ts"),
    name: "홈·결과·장부 — 지난 공고의 투찰과 K2 값 목록",
    // 결과 화면은 업체가 한 해에 넣은 공고를 한꺼번에 묻는다(#1571).
    run: async ({ database, samples }) => {
      const supplierPartyIds = Array.from({ length: 10 }, (_, index) => samples.supplierPartyId + BigInt(index));
      const auctionAttemptIds = samples.supplierAttemptIds;
      await database.execute(pastNoticesQuery({ supplierPartyIds, auctionAttemptIds }));
      await database.execute(pastListsQuery({ scoreBuildId: samples.roundSummaryBuildId ?? 0n, supplierPartyIds, auctionAttemptIds }));
    },
  },
  {
    reader: procurementFeature("past-split-warmup", "drizzle-split-workspace-reader.ts"),
    name: "서버가 뜰 때 — 값을 나누는 계정",
    run: ({ unitOfWork }) => unitOfWork.run((snapshot) => new DrizzleSplitWorkspaceReader().list(snapshot)),
  },
  {
    reader: procurementFeature("value-order", "drizzle-value-order-reader.ts"),
    name: "운영자 값 배정 — 한 달 배정 줄, 공고 지역·머리, 사업장, 회차 결과",
    // 표본 DB에는 배정이 없어 배정이 고를 공고와 업체를 표본에서 직접 준다(#1395).
    run: ({ unitOfWork, samples }) => unitOfWork.run(async (snapshot) => {
      const reader = new DrizzleValueOrderReader();
      const month = windowBefore(samples, 31);
      const auctionAttemptIds = [samples.auctionAttemptId];
      await reader.firstAssignedAt(snapshot);
      await reader.lines(snapshot, { from: month.openedFrom, before: month.openedBefore });
      await reader.areas(snapshot, auctionAttemptIds);
      await reader.heads(snapshot, auctionAttemptIds);
      await reader.businesses(snapshot, [1n]);
      await reader.rounds(snapshot, {
        auctionAttemptIds, pairs: [{ auctionAttemptId: samples.auctionAttemptId, supplierPartyId: samples.supplierPartyId }], ...windowBefore(samples, 365),
      });
    }),
  },
  {
    reader: procurementFeature("notice-board", "drizzle-recent-bid-area-reader.ts"),
    name: "넣을 공고 — 최근 넣은 지역(석 달)",
    run: ({ database, samples }) =>
      database.execute(recentBidAreasQuery({ supplierPartyIds: [samples.supplierPartyId], ...windowBefore(samples, 90), limit: 6 })),
  },
  {
    reader: procurementFeature("notice-board", "drizzle-entered-auction-reader.ts"),
    name: "넣을 공고 — 개찰 전 넣은 공고",
    run: ({ database, samples }) => database.execute(enteredAuctionsQuery({
      workspaceId: samples.workspaceId,
      registeredBusinessIds: [1n, 2n, 3n],
      asOf: samples.anchor,
      observedFrom: samples.anchor.subtract({ hours: 24 * ENTERED_OBSERVATION_DAYS }),
      limit: ENTERED_AUCTION_LIMIT + 1,
    })),
  },
  {
    reader: procurementFeature("bid-history-summary", "drizzle-bid-history-reader.ts"),
    name: "새 넣을 공고 — 지난 1년 넣은 공고의 지역·품목",
    run: ({ database, samples }) =>
      database.execute(bidHistoryTallyQuery({ supplierPartyIds: [samples.supplierPartyId], ...windowBefore(samples, 365) })),
  },
  {
    reader: procurementFeature("panel-notice", "drizzle-closed-notice-reader.ts"),
    name: "확장 패널 — 공고번호로 마감 공고 찾기(1년)",
    run: ({ database, samples }) => database.execute(closedNoticesQuery({
      workspaceId: samples.workspaceId,
      registeredBusinessId: 1n,
      supplierPartyId: samples.supplierPartyId,
      bidNo: "E260901-000001-0",
      since: windowBefore(samples, 365).openedFrom,
    })),
  },
  {
    reader: procurement("drizzle-bid-board-facet-reader.ts"),
    name: "넣을 공고 — 조건 건수",
    run: ({ database, samples }) => {
      const asOf = openAsOf(samples);
      const areas = [samples.eligibilityAreaCodeValueId];
      return new DrizzleBidBoardFacetReader(database).count({
        asOf,
        scopeAreaIds: areas,
        selectedAreaIds: areas,
        businessAreaIds: [{ businessId: 1n, areaIds: areas }],
        areaCandidates: areas,
        itemAtoms: ["육류"],
        includeUnknownItem: false,
        searchText: null,
        closesBefore: dueClosesBefore(asOf, "30d"),
        dues: (["today", "3d", "7d", "30d"] as const).map((due) => ({ due, closesBefore: dueClosesBefore(asOf, due) })),
        floorRates: BOARD_FLOOR_RATES,
      });
    },
  },
  {
    reader: procurement("drizzle-bid-board-arrival-reader.ts"),
    name: "넣을 공고 — 바뀐 줄",
    // 표본 DB에는 물러난 build가 없을 수 있어 reader는 build 확인에서 멈춘다. 두 build anti-join SQL을 직접 재 그 계획도 본다.
    run: async ({ database, samples }) => {
      const asOf = openAsOf(samples);
      const closesBefore = dueClosesBefore(asOf, "30d");
      const { limit: _limit, ...open } = boardQuery(asOf, closesBefore, [samples.eligibilityAreaCodeValueId], {
        itemAtoms: null,
        includeUnknownItem: false,
      });
      const query = { open, closesBefore, sinceBuildId: 1n, limit: 100 };
      await new DrizzleBidBoardArrivalReader(database).listArrivals(query);
      await database.execute(arrivalRowsQuery(query));
    },
  },
  {
    reader: procurement("drizzle-bid-board-item-history-reader.ts"),
    name: "넣을 공고 — 첫 품목 재료",
    run: ({ database, samples }) => new DrizzleBidBoardItemHistoryReader(database).read({
      supplierPartyIds: [samples.supplierPartyId],
      auctionAttemptIds: [samples.auctionAttemptId],
      ...windowBefore(samples, 365),
    }),
  },
  {
    reader: "apps/server/src/modules/reference/infrastructure/drizzle/drizzle-code-reader.ts",
    name: "코드 목록",
    run: ({ database }) => new DrizzleCodeReader(database).readActiveRelease({ scheme: "eat:auction-location-sigungu", grain: null }),
  },
  {
    reader: "apps/server/src/modules/entitlement/infrastructure/drizzle/drizzle-seat-assignment-store.ts",
    name: "자리 배정 근거",
    run: async ({ database, samples }) => {
      const store = new DrizzleSeatAssignmentStore(database);
      await store.readBasis({ auctionAttemptId: samples.auctionAttemptId, at: samples.anchor });
      await store.readCurrent(samples.auctionAttemptId);
    },
  },
  {
    reader: "apps/server/src/modules/account/infrastructure/drizzle/drizzle-account-repository.ts",
    name: "업체 이름표",
    run: ({ database, samples }) => new DrizzleAccountRepository(database).findSupplierLabels([samples.supplierPartyId]),
  },
  {
    reader: "apps/server/src/modules/account/infrastructure/drizzle/drizzle-registered-business-reader.ts",
    name: "등록 사업자 목록",
    run: ({ unitOfWork, samples }) => unitOfWork.run((snapshot) => new DrizzleRegisteredBusinessReader().list(snapshot, samples.workspaceId)),
  },
  {
    reader: "apps/server/src/modules/account/infrastructure/drizzle/drizzle-operator-grant-reader.ts",
    name: "운영자 권한",
    run: ({ database }) => new DrizzleOperatorGrantReader(database).hasActiveGrant(1n),
  },
  {
    reader: "apps/server/src/modules/account/infrastructure/drizzle/drizzle-operator-customer-reader.ts",
    name: "운영자 고객 목록·고객 한 명",
    run: async ({ database, samples }) => {
      const reader = new DrizzleOperatorCustomerReader(database);
      const now = samples.anchor;
      const month = { start: now.subtract({ hours: 24 * 30 }), end: now };
      const page = {
        state: "all",
        changed: "all",
        sort: "ends",
        offset: 0,
        limit: 50,
        now,
        endingBefore: now.add({ hours: 24 * 7 }),
        monthStart: month.start,
        monthEnd: month.end,
        changedSince: now.subtract({ hours: 24 * 7 }),
      } as const;
      // 첫 화면(거르기 없음)과 찾기 둘 다 운영 화면이 보내는 모양이다.
      await reader.findPage({ ...page, query: null });
      await reader.findPage({ ...page, query: { text: "축산", businessNumberPrefix: null } });
      await reader.findOne(samples.workspaceId, month);
    },
  },
  {
    reader: "apps/server/src/modules/account/infrastructure/drizzle/drizzle-operator-task-reader.ts",
    name: "운영자 할 일(새 고객·다시 연락·줄 설명)",
    run: async ({ database, samples }) => {
      const reader = new DrizzleOperatorTaskReader(database);
      const page = { offset: 0, limit: 50 } as const;
      const today = samples.anchor.toZonedDateTimeISO("Asia/Seoul").toPlainDate();
      await reader.newCustomers(page);
      const ids = await reader.newCustomerIds();
      await reader.followUps(today, page);
      await reader.describeCustomers([samples.workspaceId]);
      await reader.describeFirms([samples.supplierPartyId], [samples.workspaceId, ...ids], 3);
    },
  },
  {
    reader: "apps/server/src/modules/entitlement/infrastructure/drizzle/drizzle-pass-task-reader.ts",
    name: "운영자 할 일(만료 7일 전·만료됨·이용 중)",
    run: async ({ database, samples }) => {
      const reader = new DrizzlePassTaskReader(database);
      const window = { now: samples.anchor, today: samples.anchor.toZonedDateTimeISO("Asia/Seoul").toPlainDate() };
      const page = { offset: 0, limit: 50 } as const;
      await reader.expiring(window, page);
      await reader.expired(window, page);
      await reader.standing(window);
    },
  },
  {
    reader: "apps/server/src/modules/procurement/shared/firm-period/infrastructure/drizzle/drizzle-firm-period-reader.ts",
    name: "운영자 업체 목록(전국 업체의 12달 합계)",
    // 표본 DB에는 업체 회차의 활성 build가 없어 reader만 부르면 계보만 묻고 끝난다. 목록을 읽는 문장은 따로 보낸다.
    run: async ({ database, unitOfWork, samples }) => {
      await unitOfWork.run((snapshot) => new DrizzleFirmPeriodReader().readBuild(snapshot));
      await database.execute(firmPeriodQuery(1n));
      const window = windowBefore(samples, 365);
      const scope = {
        buildId: 1n, supplierPartyId: samples.supplierPartyId, fromKst: kstDateOf(window.openedFrom), throughKst: kstDateOf(window.openedBefore),
      };
      await database.execute(closestNextRankQuery(scope));
      await database.execute(monthCountsQuery(scope));
      await database.execute(nextRanksQuery(scope, 500));
    },
  },
  {
    reader: "apps/server/src/modules/account/operator-firm-call/infrastructure/drizzle/drizzle-firm-call-reader.ts",
    name: "운영자 업체 통화(담은 업체, 업체 하나의 연락 상태와 지난 통화)",
    run: ({ unitOfWork, samples }) => unitOfWork.run(async (snapshot) => {
      const reader = new DrizzleFirmCallReader();
      await reader.listEntries(snapshot);
      await reader.states(snapshot, [samples.supplierPartyId]);
      await reader.recordSentFirms(snapshot);
      await reader.contactedFirms(snapshot);
      await reader.accountSeats(snapshot);
      await reader.operators(snapshot);
      await reader.endedCalls(snapshot, samples.supplierPartyId, 200);
    }),
  },
  {
    reader: "apps/server/src/modules/account/shared/firm-value-comparison/infrastructure/drizzle/drizzle-firm-value-comparison-reader.ts",
    name: "업체 값 비교(마지막 발행의 전국 업체 합계, 업체 하나의 달별 줄)",
    run: ({ unitOfWork, samples }) => unitOfWork.run(async (snapshot) => {
      const reader = new DrizzleFirmValueComparisonReader();
      await reader.list(snapshot);
      await reader.firm(snapshot, samples.supplierPartyId);
    }),
  },
  {
    reader: "apps/server/src/modules/account/firm-record/infrastructure/drizzle/drizzle-record-holder-reader.ts",
    name: "투찰 기록의 주인(이름·사업자번호와 운영자 연락처)",
    run: ({ unitOfWork, samples }) => unitOfWork.run(async (snapshot) => {
      await new DrizzleRecordHolderReader().holder(snapshot, samples.supplierPartyId);
    }),
  },
  {
    reader: "apps/server/src/modules/account/operator-trial-account/infrastructure/drizzle/drizzle-trial-account-reader.ts",
    name: "체험 계정 번호(종류 하나에 계정 하나)",
    run: ({ unitOfWork }) => unitOfWork.run((snapshot) => new DrizzleTrialAccountReader().find(snapshot)),
  },
  {
    reader: procurement("drizzle-shared-customer-reader.ts"),
    name: "운영자 함께 넣은 고객(새 고객 요약·고객 화면·함께 넣은 공고)",
    // 할 일은 새 고객 전부를, 고객 화면은 한 고객을 대상으로 세는 고객 전부와 견준다. 세는 고객 목록은 할 일 reader가 내는 그대로 쓴다.
    run: async ({ database, samples }) => {
      const tasks = new DrizzleOperatorTaskReader(database);
      const passes = new DrizzlePassTaskReader(database);
      const newIds = await tasks.newCustomerIds();
      const standing = await passes.standing({ now: samples.anchor, today: samples.anchor.toZonedDateTimeISO("Asia/Seoul").toPlainDate() });
      const counted = [...new Set([...standing.recentlyEnded, ...newIds, ...standing.active, samples.workspaceId])];
      const reader = new DrizzleSharedCustomerReader(database);
      const window = windowBefore(samples, 365);
      await reader.compare({ targetWorkspaceIds: [...newIds, samples.workspaceId], counterpartWorkspaceIds: counted, window });
      await reader.compare({ targetWorkspaceIds: [samples.workspaceId], counterpartWorkspaceIds: counted, window });
      await reader.attempts({ registeredBusinessId: 1n, counterpartWorkspaceId: samples.workspaceId, window, limit: 500 });
      // 업체 화면은 업체를 투찰 한 줄로 넣어 같은 쌍 규칙으로 센다(#712).
      await reader.compareFirm({ supplierPartyId: samples.supplierPartyId, counterpartWorkspaceIds: counted, window });
      await reader.firmAttempts({ supplierPartyId: samples.supplierPartyId, counterpartWorkspaceId: samples.workspaceId, window, limit: 500 });
    },
  },
  {
    reader: "apps/server/src/modules/account/infrastructure/drizzle/drizzle-operator-firm-sales-store.ts",
    name: "운영자 업체 한 곳(최근 명단 이름·지역, 영업 안 함 이력, 전화번호)",
    run: ({ database, samples }) => new DrizzleOperatorFirmSalesStore(database).read(samples.supplierPartyId, 50),
  },
  {
    reader: "apps/server/src/modules/account/infrastructure/drizzle/drizzle-readiness-reader.ts",
    name: "내 준비 상태(사업장 첫 eaT 관측·이용권 기간)",
    run: ({ database, samples }) => new DrizzleReadinessReader(database).read(samples.workspaceId),
  },
  {
    reader: "apps/server/src/modules/operations/infrastructure/drizzle/drizzle-collection-monitor-reader.ts",
    name: "운영자 수집 관제 보드·모드 하나",
    run: async ({ database, samples }) => {
      const reader = new DrizzleCollectionMonitorReader(database);
      await reader.readBoard(samples.anchor);
      await reader.readSource(1n, samples.anchor);
    },
  },
  {
    reader: "apps/server/src/modules/operations/infrastructure/drizzle/drizzle-intake-status-reader.ts",
    name: "수집 표지(갈래별 마지막 발행·도는 회차·활성 build)",
    run: ({ database, samples }) => new DrizzleIntakeStatusReader(database).read(samples.anchor),
  },
  {
    reader: "apps/server/src/modules/operations/infrastructure/drizzle/drizzle-intake-today-reader.ts",
    name: "오늘 수집(회차 띠·시도별 건수·회차 묶음 쪽, 두 갈래)",
    run: async ({ database, samples }) => {
      const reader = new DrizzleIntakeTodayReader(database);
      // 표본 DB에 활성 build가 없어도 문장의 계획을 보게 build id를 직접 넘긴다. 하루는 기준 시각 앞 24시간이다.
      const window = { from: samples.anchor.subtract({ hours: 24 }), until: samples.anchor, asOf: samples.anchor };
      for (const kind of ["notices", "results"] as const) {
        const active = await reader.activeBuild(kind);
        const scope = { kind, buildId: active?.lineage.buildId ?? 1n, rounds: active?.rounds ?? null, window, eligibilityAreaIds: null };
        await reader.overview(scope);
        await reader.page(scope, { sidoId: null, runId: null, cursor: null, perRun: 3, limit: 20 });
        await reader.page(scope, { sidoId: null, runId: "00000000-0000-4000-8000-000000000001", cursor: 1n, perRun: 3, limit: 20 });
      }
    },
  },
  {
    reader: "apps/server/src/modules/operations/infrastructure/drizzle/drizzle-intake-today-reader.ts",
    name: "홈 전국 칸(최근 목록 거름·품목 수·낙찰 업체 순위·앞날 마지막 공고·개찰 예정 수)",
    run: async ({ database, samples }) => {
      const reader = new DrizzleIntakeTodayReader(database);
      const window = { from: samples.anchor.subtract({ hours: 24 }), until: samples.anchor, asOf: samples.anchor };
      const notices = { kind: "notices" as const, buildId: (await reader.activeBuild("notices"))?.lineage.buildId ?? 1n, rounds: null, window, eligibilityAreaIds: null };
      const active = await reader.activeBuild("results");
      const rounds = active?.rounds ?? null;
      const results = { kind: "results" as const, buildId: active?.lineage.buildId ?? 1n, rounds, window, eligibilityAreaIds: null };
      // 홈 새 공고 펼침의 가장 무거운 꼴이다 — 품목(미표시 포함)과 찾기를 함께 건 최근 60줄.
      await reader.page(notices, {
        sidoId: null, runId: null, cursor: null, perRun: null, limit: 60,
        filter: { items: ["육류"], itemUnknown: "include", searchText: "초등학교" },
      });
      await reader.itemCounts(notices);
      await reader.lastArrivalBefore(notices);
      await reader.page(results, { sidoId: null, runId: null, cursor: null, perRun: null, limit: 60 });
      await reader.winners(results, 10);
      await reader.openings({ from: window.from, until: window.from.add({ hours: 24 * 15 }), asOf: samples.anchor });
    },
  },
  {
    reader: "apps/server/src/modules/operations/national-board/infrastructure/drizzle/drizzle-national-board-reader.ts",
    name: "홈 전국 현황판(지역 사전·지역별 건수·다음 개찰일, 가장 최근에 들어온 때, 시간순 목록의 첫 쪽·지역 거름·다음 쪽·묶음 이어 읽기)",
    run: ({ database, samples }) => new DrizzleNationalBoardReader(database).inSnapshot(async (snapshot) => {
      const window = { from: samples.anchor.subtract({ hours: 24 }), until: samples.anchor, asOf: samples.anchor };
      const page = { before: null, instants: 30, rowsPerGroup: 7 };
      const everything = { kind: null, sidoId: null, sigunguIds: null };
      const picked = { kind: null, sidoId: samples.sidoCodeValueId, sigunguIds: [samples.sigunguCodeValueId] };
      await snapshot.regionCodes(samples.anchor);
      await snapshot.regionCounts(window);
      await snapshot.nextOpening(window.from, window.from.add({ hours: 24 * 15 }));
      await snapshot.latestArrival(window.from.subtract({ hours: 24 * 7 }), window.until);
      await snapshot.feedPage(window, everything, page);
      await snapshot.feedPage(window, picked, { ...page, before: samples.anchor });
      await snapshot.feedGroup(window, { ...everything, kind: "results" }, { kind: "results", arrivedAt: samples.anchor, after: samples.auctionAttemptId, rows: 200 });
    }),
  },
  {
    reader: "apps/server/src/modules/operations/infrastructure/drizzle/drizzle-intake-today-reader.ts",
    name: "오늘 수집 참가제한지역 거름(내 지역 보기, 두 갈래의 회차 띠·시도별 건수·쪽)",
    run: async ({ database, samples }) => {
      const reader = new DrizzleIntakeTodayReader(database);
      const window = { from: samples.anchor.subtract({ hours: 24 }), until: samples.anchor, asOf: samples.anchor };
      for (const kind of ["notices", "results"] as const) {
        const active = await reader.activeBuild(kind);
        // 화면이 내 사업장 지역으로 보내는 목록이다. 표본 회차의 제한지역 하나로 거름이 실제 개정본을 짚게 한다.
        const scope = { kind, buildId: active?.lineage.buildId ?? 1n, rounds: active?.rounds ?? null, window, eligibilityAreaIds: [samples.eligibilityAreaCodeValueId] };
        await reader.overview(scope);
        await reader.page(scope, { sidoId: null, runId: null, cursor: null, perRun: 3, limit: 20 });
        await reader.page(scope, { sidoId: samples.sidoCodeValueId, runId: "00000000-0000-4000-8000-000000000001", cursor: 1n, perRun: 3, limit: 20 });
      }
    },
  },
];
