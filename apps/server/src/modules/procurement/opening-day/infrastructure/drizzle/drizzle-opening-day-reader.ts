/**
 * @module 책임: 개찰 하루 port를 회차 요약 계보·상태 묶음·공고 줄·지역 코드의 네 문장으로 구현하고 행을 도메인 값으로 옮긴다.
 *
 * 매핑은 좁히기만 한다. 금액·비율·시각이 계약 밖이면 추측해 메우지 않고 던져 503이 되게 한다(AGENTS 3).
 */
import type { Temporal } from "@eatbid/domain";

import { roundSummaryOf } from "../../../../../platform/database/round-summary/round-summary-relation";
import { transactionDatabase, type TransactionHandle } from "../../../../../platform/database/unit-of-work";
import type { AuctionLedgerWindow } from "../../../application/auction-ledger-reader";
import { readCodeReferences, rowsOf } from "../../../infrastructure/drizzle/drizzle-auction-ledger-reader";
import { postgresInstant, type AuctionReadDatabase } from "../../../infrastructure/drizzle/drizzle-auction-reader";
import { ORG_ROUND_SUMMARY, readActiveMartBuildLineage } from "../../../infrastructure/drizzle/drizzle-mart-build-reader";
import { baseRelativeBidRateValue, bidRateValue, bigintValue, moneyValue, observedLabel } from "../../../infrastructure/drizzle/postgres-row-values";
import { floorGapPoints } from "../../application/floor-gap-points";
import type { OpeningDayFactsRecord, OpeningDayGroupRecord, OpeningDayReader, OpeningDayRoundRecord } from "../../application/opening-day-reader";
import type { OpeningDayStateFacts } from "../../application/opening-day-state";
import { openingDayGroupsQuery, openingDayRoundsQuery } from "./opening-day-query";
import { referencesOf } from "./opening-region-references";

type DatabaseId = string | bigint;

type StateRow = Readonly<{
  opened_at: Parameters<typeof postgresInstant>[0];
  awarded: boolean;
  source_failed: boolean;
  roster_observed: boolean;
}>;

type GroupRow = StateRow & Readonly<{ sido_id: DatabaseId | null; count: number }>;

type RoundRow = StateRow & Readonly<{
  auction_attempt_id: DatabaseId;
  organization_label: string | null;
  title: string | null;
  item_label: string | null;
  region_sido_code_value_id: DatabaseId | null;
  region_sigungu_code_value_id: DatabaseId | null;
  base_amount: string;
  currency: string;
  floor_rate: string | null;
  floor_base_rate: string | null;
  award_base_rate: string | null;
  bidder_count: number;
  unobserved_amount_count: number;
  below_floor_count: number | null;
  above_floor_points: string;
  below_floor_points: string;
  award_name: string | null;
  award_amount: string | null;
}>;

const optionalId = (value: DatabaseId | null): bigint | null => value === null ? null : bigintValue(value);

export class DrizzleOpeningDayReader implements OpeningDayReader {
  async find(
    snapshot: TransactionHandle,
    input: AuctionLedgerWindow & { readonly sidoCodeValueId: bigint | null },
  ): Promise<OpeningDayFactsRecord> {
    // 한 스냅샷이라 계보와 줄이 같은 build를 말한다.
    const lineage = await readActiveMartBuildLineage(transactionDatabase(snapshot) as AuctionReadDatabase, ORG_ROUND_SUMMARY);
    const summary = await roundSummaryOf(snapshot);
    if (summary === null) return { lineage, groups: [], rounds: [], regions: [] };
    const groups = (await rowsOf<GroupRow>(snapshot, openingDayGroupsQuery(summary, input))).map(groupOf);
    const rounds = (await rowsOf<RoundRow>(snapshot, openingDayRoundsQuery(summary, input))).map(roundOf);
    const regionIds = [...groups.map((group) => group.sidoCodeValueId), ...rounds.map((round) => round.sigunguCodeValueId)];
    return { lineage, groups, rounds, regions: await referencesOf(regionIds, (ids) => readCodeReferences(snapshot, ids)) };
  }
}

function stateFactsOf(row: StateRow): OpeningDayStateFacts {
  const scheduledOpeningAt: Temporal.Instant | null = postgresInstant(row.opened_at);
  if (scheduledOpeningAt === null) throw new TypeError("Opening day round has no scheduled opening");
  return { scheduledOpeningAt, awarded: row.awarded, sourceFailed: row.source_failed, rosterObserved: row.roster_observed };
}

function groupOf(row: GroupRow): OpeningDayGroupRecord {
  return { ...stateFactsOf(row), sidoCodeValueId: optionalId(row.sido_id), count: row.count };
}

function roundOf(row: RoundRow): OpeningDayRoundRecord {
  return {
    ...stateFactsOf(row),
    auctionAttemptId: bigintValue(row.auction_attempt_id),
    organizationLabel: observedLabel(row.organization_label),
    title: observedLabel(row.title),
    itemLabel: observedLabel(row.item_label),
    sidoCodeValueId: optionalId(row.region_sido_code_value_id),
    sigunguCodeValueId: optionalId(row.region_sigungu_code_value_id),
    baseAmount: moneyValue(row.base_amount, row.currency, true),
    floorRate: bidRateValue(row.floor_rate),
    floorBaseRate: baseRelativeBidRateValue(row.floor_base_rate),
    bidderCount: row.bidder_count,
    unobservedAmountCount: row.unobserved_amount_count,
    belowFloorCount: row.below_floor_count,
    submittedPoints: { aboveFloor: floorGapPoints(row.above_floor_points), belowFloor: floorGapPoints(row.below_floor_points) },
    awardName: observedLabel(row.award_name),
    awardBaseRate: baseRelativeBidRateValue(row.award_base_rate),
    awardAmount: moneyValue(row.award_amount, row.currency, false),
  };
}
