/**
 * @module 책임: 학교의 지난 회차(`listOrganizationRounds`) use case — 기간·`before`·`around`·명단 공개 전 회차를 뺀 창을 정하고, 장부와 같은 판정으로 회차마다
 * 결과·하한·낙찰 업체를 매기며 앞서 고른 회차의 명단 투찰을 기초금액 대비 % 점으로 옮긴다 — 를 소유한다(#1245).
 */
import type { AuctionItemAtom } from "@eatbid/contracts";
import type { Clock, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import type { RoundSummaryBasis } from "../../../../platform/database/round-summary/round-summary-basis";
import { organizationId as toOrganizationId } from "../../domain/organization-id";
import type { AnalysisItemFilter } from "../../application/analysis-time-series-reader";
import {
  belowFloorRate,
  ledgerFloorOf,
  rosterValueOf,
  roundOutcomeOf,
  roundWinnerOf,
  type LedgerOutcome,
  type LedgerValue,
  type LedgerWinner,
} from "../../application/auction-ledger-row";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import { ledgerOpenedRange, organizationLedgerWindow } from "../../application/get-auction-ledger";
import type { MartBuildLineage } from "../../application/mart-build-lineage";
import { OrganizationNotFound } from "../../application/organization-not-found";
import { kstMonthOf, kstMonthStart, shiftKstMonth } from "../../domain/kst-month";
import type { BaseRelativeBidRate, BidRate, Money } from "@eatbid/domain";
import { ROSTER_PUBLISH_DELAY } from "../../shared/roster-publication/application/roster-publication";
import type { OrganizationRoundReader, OrganizationRoundRead } from "./organization-round-reader";

/** 한 응답의 회차 상한이다. 공개 계약 `maxOrganizationRounds`와 같다. */
export const ORGANIZATION_ROUNDS_LIMIT = 200;
/** 점을 싣는 회차 수의 기본값이다. 공고 상세 첫 화면이 그리는 같은 품목 최근 12건이다. */
export const DEFAULT_ROUND_POINTS = 12;

export interface ListOrganizationRoundsInput {
  readonly organizationId: bigint;
  readonly months: 12 | 24;
  readonly itemFilter: AnalysisItemFilter;
  readonly floorRate: string | null;
  readonly before: Temporal.Instant | null;
  /** 기간의 가운데에 둘 시각이다. null이면 기간이 이번 달에서 끝난다. */
  readonly around: Temporal.Instant | null;
  /** 0이면 점을 싣지 않는다. */
  readonly pointsLimit: number;
}

export interface OrganizationRoundPointRecord {
  readonly supplierPartyId: bigint;
  readonly rate: BaseRelativeBidRate;
  readonly belowFloor: boolean | null;
}

export interface OrganizationRoundRecord {
  readonly auctionAttemptId: bigint;
  readonly openedAt: Temporal.Instant;
  readonly displayBidNo: string | null;
  readonly items: readonly AuctionItemAtom[];
  readonly floorRate: BidRate | null;
  readonly baseAmount: Money;
  readonly floor: LedgerValue | null;
  readonly outcome: LedgerOutcome;
  readonly winner: LedgerWinner | null;
  readonly bidderCount: number;
  /** 점을 싣기로 고른 회차에만 있다. 예정가격을 몰라 %로 옮길 수 없으면 null이다. */
  readonly points?: readonly OrganizationRoundPointRecord[] | null;
}

export interface OrganizationRoundsRecord {
  readonly asOf: Temporal.Instant;
  readonly window: { readonly openedFrom: Temporal.Instant; readonly openedBefore: Temporal.Instant };
  readonly rounds: readonly OrganizationRoundRecord[];
  readonly sampleCount: number;
  readonly itemCounts: ReadonlyMap<AuctionItemAtom, number>;
  readonly itemUnobserved: number;
  readonly lineage: MartBuildLineage | null;
  /** 회차가 담은 결과 수집의 범위다. 활성 build가 없으면 null이다(ADR 0140). */
  readonly basis: RoundSummaryBasis | null;
}

function earlier(left: Temporal.Instant, right: Temporal.Instant): Temporal.Instant {
  return left.epochNanoseconds <= right.epochNanoseconds ? left : right;
}

/**
 * 창의 마지막 달에 드는 시각이다. `around`가 있으면 그 달 뒤로 기간의 반을 두되 지금을 넘지 않는다. 넘는 만큼은 앞쪽이 길어져 기간의 길이가 그대로다 —
 * 최근 공고에서는 `around`를 보내지 않은 창과 같다. 아직 개찰하지 않은 공고의 시각은 지금으로 본다.
 */
function windowEndOf(around: Temporal.Instant | null, months: 12 | 24, asOf: Temporal.Instant): Temporal.Instant {
  if (around === null) return asOf;
  const lastMonth = shiftKstMonth(kstMonthOf(earlier(around, asOf)), months / 2 - 1);
  return earlier(asOf, kstMonthStart(lastMonth));
}

/**
 * 명단 투찰을 점으로 옮긴다. 셈은 장부의 내 값·명단과 같은 `rosterValueOf`다 — 같은 투찰이 두 화면에서 다른 %가 되지 않는다. 예정가격을 모르거나
 * 기초금액과 같은 축의 금액이 아니면 한 줄도 옮길 수 없으므로 null이다.
 */
function pointsOf(read: OrganizationRoundRead): readonly OrganizationRoundPointRecord[] | null | undefined {
  if (read.bids === undefined) return undefined;
  if (read.fact.plannedAmount === null) return null;
  const points: OrganizationRoundPointRecord[] = [];
  for (const bid of read.bids) {
    const value = rosterValueOf(bid.amount, bid.bidRate, read.fact);
    if (value === null) return null;
    points.push({ supplierPartyId: bid.supplierPartyId, rate: value.rate, belowFloor: belowFloorRate(bid.bidRate, read.fact.floorRate) });
  }
  return points;
}

function roundOf(read: OrganizationRoundRead): OrganizationRoundRecord {
  const { fact } = read;
  const outcome = roundOutcomeOf(fact);
  const record: OrganizationRoundRecord = {
    auctionAttemptId: fact.auctionAttemptId,
    openedAt: fact.openedAt,
    displayBidNo: fact.displayBidNo,
    items: read.items,
    floorRate: fact.floorRate,
    baseAmount: fact.baseAmount,
    floor: ledgerFloorOf(fact),
    outcome,
    winner: roundWinnerOf(fact, outcome) ?? null,
    bidderCount: fact.bidderCount,
  };
  const points = pointsOf(read);
  return points === undefined ? record : { ...record, points };
}

/**
 * 학교의 공개 사실이라 계정을 묻지 않는다. 요청당 시각을 한 번 읽어(AGENTS 17) 창의 끝을 "지금 − 20분"으로도 자른다 — 개찰 + 20분 전 회차의 결과를
 * 보이지 않는 결과 화면 규칙(12-14 결정 9)과 같고, 그 뒤에 관측한 명단이 몇 분 사이 보였다 숨었다 하지 않는다.
 */
export class ListOrganizationRounds {
  constructor(private readonly reader: OrganizationRoundReader, private readonly clock: Clock) {}

  execute(input: ListOrganizationRoundsInput): Effect.Effect<OrganizationRoundsRecord, OrganizationNotFound | ProcurementDependencyUnavailable> {
    return Effect.tryPromise({
      try: () => this.read(input),
      catch: (cause) => cause instanceof OrganizationNotFound ? cause : new ProcurementDependencyUnavailable(cause),
    });
  }

  private async read(input: ListOrganizationRoundsInput): Promise<OrganizationRoundsRecord> {
    const asOf = this.clock.now();
    const range = ledgerOpenedRange(organizationLedgerWindow(input.months, windowEndOf(input.around, input.months, asOf)), asOf);
    const published = earlier(range.openedBefore, asOf.subtract(ROSTER_PUBLISH_DELAY));
    const window = { openedFrom: range.openedFrom, openedBefore: input.before === null ? published : earlier(published, input.before) };
    const read = await this.reader.readRounds({
      organizationId: input.organizationId,
      ...window,
      itemFilter: input.itemFilter,
      floorRate: input.floorRate,
      around: input.around,
      limit: ORGANIZATION_ROUNDS_LIMIT,
      pointsLimit: input.pointsLimit,
    });
    if (read === null) throw new OrganizationNotFound(toOrganizationId(input.organizationId));
    return {
      asOf,
      window,
      rounds: read.rounds.map(roundOf),
      sampleCount: read.sampleCount,
      itemCounts: read.itemCounts,
      itemUnobserved: read.itemUnobserved,
      lineage: read.lineage,
      basis: read.basis,
    };
  }
}
