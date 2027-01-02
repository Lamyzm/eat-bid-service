/** @module 책임: 업체 12달 합계 port를 활성 `firm_round_entry` build의 `mart.firm_period_summary` 줄과 그 build의 업체 줄로 구현한다(ADR 0157·0163). */
import { auctionItemAtomSchema, CODE_SCHEME_NAMES } from "@eatbid/contracts";
import { baseRelativeBidRate, canonicalDecimal, krw } from "@eatbid/domain";
import { sql, type SQL } from "drizzle-orm";

import { bigintArrayLiteral, firstRow } from "../../../../../../platform/database/sql-values";
import { transactionDatabase, type TransactionHandle } from "../../../../../../platform/database/unit-of-work";
import { kstDate } from "../../../../domain/kst-day";
import { kstMonth } from "../../../../domain/kst-month";
import type { AuctionReadDatabase } from "../../../../infrastructure/drizzle/drizzle-auction-reader";
import { readActiveMartBuildLineage } from "../../../../infrastructure/drizzle/drizzle-mart-build-reader";
import { bigintValue } from "../../../../infrastructure/drizzle/postgres-row-values";
import type {
  ClosestNextRankRecord, FirmPeriodBuildRecord, FirmPeriodBuildScope, FirmPeriodReader, NextRankRecord,
} from "../../application/firm-period-reader";
import type { FirmMonthCounts } from "../../domain/firm-month-counts";
import { AVERAGE_SCALE, type FirmPeriodTotals } from "../../domain/firm-period-totals";
import { closestNextRankQuery, type ClosestNextRankRow } from "./closest-next-rank-query";
import { monthCountsQuery, type MonthCountsRow } from "./month-counts-query";
import type { NextRankScope } from "./next-rank-sql";
import { nextRanksQuery, type NextRankRow } from "./next-ranks-query";

/** 업체마다 센 합계는 이 mart의 build가 함께 채운다(ADR 0157 결정 1). */
const FIRM_ROUND_MART = "firm_round_entry";

interface FirmRow {
  readonly supplier_party_id: string;
  readonly supplier_label: string | null;
  readonly period_from_kst: string;
  readonly period_through_kst: string;
  readonly bid_count: number;
  readonly awarded_count: number;
  readonly average_award_count: string;
  readonly next_rank_count: number;
  readonly below_floor_count: number;
  readonly awarded_amount: string | null;
  readonly last_opened_on: string;
  readonly high_bid_floor_multiplier: string | null;
  readonly high_bid_count: number | null;
  readonly high_bid_awarded_count: number | null;
  readonly high_bid_average_award_count: string | null;
  readonly recommendable_bid_count: number | null;
  readonly unknown_floor_bid_count: number | null;
  readonly main_area_code_value_id: string | null;
  readonly main_area_bid_count: number | null;
  readonly single_item_bid_count: number;
  readonly several_item_bid_count: number;
  readonly first_item: string | null;
  readonly first_item_bid_count: number | null;
  readonly second_item: string | null;
  readonly second_item_bid_count: number | null;
}

function totalsOf(row: FirmRow): FirmPeriodTotals {
  const topItems = [[row.first_item, row.first_item_bid_count], [row.second_item, row.second_item_bid_count]] as const;
  return {
    supplierPartyId: bigintValue(row.supplier_party_id),
    supplierLabel: row.supplier_label,
    bidCount: row.bid_count,
    awardedCount: row.awarded_count,
    averageAwardCount: canonicalDecimal(row.average_award_count, AVERAGE_SCALE),
    nextRankCount: row.next_rank_count,
    belowFloorCount: row.below_floor_count,
    awardedAmount: row.awarded_amount === null ? null : krw(canonicalDecimal(row.awarded_amount, 2)),
    lastOpenedOn: kstDate(row.last_opened_on),
    highBids: row.high_bid_count === null || row.high_bid_awarded_count === null || row.high_bid_average_award_count === null ? null : {
      bidCount: row.high_bid_count,
      awardedCount: row.high_bid_awarded_count,
      averageAwardCount: canonicalDecimal(row.high_bid_average_award_count, AVERAGE_SCALE),
    },
    recommendableBids: row.recommendable_bid_count === null || row.unknown_floor_bid_count === null
      ? null
      : { bidCount: row.recommendable_bid_count, unknownFloorBidCount: row.unknown_floor_bid_count },
    mainArea: row.main_area_code_value_id === null || row.main_area_bid_count === null
      ? null
      : { codeValueId: bigintValue(row.main_area_code_value_id), bidCount: row.main_area_bid_count },
    singleItemBidCount: row.single_item_bid_count,
    severalItemBidCount: row.several_item_bid_count,
    topItems: topItems.flatMap(([code, bidCount]) => code === null || bidCount === null ? [] : [{ item: auctionItemAtomSchema.parse(code), bidCount }]),
  };
}

/** build 하나의 업체를 투찰이 많은 순으로 읽는다. 업체를 적지 않으면 전부다. 읽기 계획 검사가 활성 build 없이도 이 문장을 보낸다. */
export const firmPeriodQuery = (buildId: bigint, supplierPartyIds?: readonly bigint[]): SQL => sql`
    with item as (
      select value.code_value_id, value.code::text as code
        from core.code_value value
        join core.code_scheme scheme on scheme.code_scheme_id = value.code_scheme_id
       where scheme.namespace = ${CODE_SCHEME_NAMES.auctionItem}
    )
    select firm.supplier_party_id::text, nullif(firm.supplier_label, '') as supplier_label,
           firm.period_from_kst::text, firm.period_through_kst::text,
           firm.bid_count, firm.awarded_count, firm.average_award_count::text, firm.next_rank_count, firm.below_floor_count,
           firm.awarded_amount::text, (firm.last_opened_at at time zone 'Asia/Seoul')::date::text as last_opened_on,
           firm.high_bid_floor_multiplier::text, firm.high_bid_count, firm.high_bid_awarded_count, firm.high_bid_average_award_count::text,
           firm.recommendable_bid_count, firm.unknown_floor_bid_count,
           firm.main_area_code_value_id::text, firm.main_area_bid_count,
           firm.single_item_bid_count, firm.several_item_bid_count,
           first_item.code as first_item, firm.first_item_bid_count, second_item.code as second_item, firm.second_item_bid_count
      from mart.firm_period_summary firm
      left join item first_item on first_item.code_value_id = firm.first_item_code_value_id
      left join item second_item on second_item.code_value_id = firm.second_item_code_value_id
     where firm.build_id = ${buildId}::bigint
       ${supplierPartyIds === undefined ? sql`` : sql`and firm.supplier_party_id = any(${bigintArrayLiteral(supplierPartyIds)}::bigint[])`}
     order by firm.bid_count desc, firm.supplier_party_id
  `;

const scopeOf = (supplierPartyId: bigint, build: FirmPeriodBuildScope): NextRankScope => ({
  buildId: build.lineage.buildId, supplierPartyId, fromKst: build.fromKst, throughKst: build.throughKst,
});

const money = (amount: string) => krw(canonicalDecimal(amount, 2));
const rate = (value: string) => baseRelativeBidRate(canonicalDecimal(value, 4));

function amountsOf(row: NextRankRow): NextRankRecord["amounts"] {
  if (row.own_amount === null || row.awarded_amount === null || row.gap_amount === null) return null;
  // 비율로 고른 공고라 관측 금액의 앞뒤가 반올림만큼 뒤집힐 수 있다. 낙찰값보다 낮은 값을 바로 다음 순위라고 적지 않는다.
  if (row.gap_amount.startsWith("-")) return null;
  return { own: money(row.own_amount), awarded: money(row.awarded_amount), gap: money(row.gap_amount) };
}

export class DrizzleFirmPeriodReader implements FirmPeriodReader {
  async readBuild(transaction: TransactionHandle, supplierPartyIds?: readonly bigint[]): Promise<FirmPeriodBuildRecord | null> {
    const database = transactionDatabase(transaction) as AuctionReadDatabase;
    const lineage = await readActiveMartBuildLineage(database, FIRM_ROUND_MART);
    if (lineage === null) return null;
    const result = await database.execute(firmPeriodQuery(lineage.buildId, supplierPartyIds));
    const found = Array.isArray(result) ? result as ReadonlyArray<FirmRow> : [];
    const [first] = found;
    if (first === undefined) return null;
    return {
      lineage,
      fromKst: kstDate(first.period_from_kst),
      throughKst: kstDate(first.period_through_kst),
      highBidFloorMultiplier: first.high_bid_floor_multiplier === null ? null : canonicalDecimal(first.high_bid_floor_multiplier, 4),
      firms: found.map(totalsOf),
    };
  }

  async closestNextRank(
    transaction: TransactionHandle,
    supplierPartyId: bigint,
    build: FirmPeriodBuildScope,
  ): Promise<ClosestNextRankRecord | null> {
    const row = await firstRow<ClosestNextRankRow>(
      transactionDatabase(transaction) as AuctionReadDatabase, closestNextRankQuery(scopeOf(supplierPartyId, build)),
    );
    return row === undefined ? null : {
      auctionAttemptId: bigintValue(row.auction_attempt_id),
      openedOn: kstDate(row.opened_on),
      organizationLabel: row.organization_label,
      gapAmount: krw(canonicalDecimal(row.gap_amount, 2)),
    };
  }

  async monthCounts(transaction: TransactionHandle, supplierPartyId: bigint, build: FirmPeriodBuildScope): Promise<readonly FirmMonthCounts[]> {
    const database = transactionDatabase(transaction) as AuctionReadDatabase;
    const result = await database.execute(monthCountsQuery(scopeOf(supplierPartyId, build)));
    return (result as unknown as ReadonlyArray<MonthCountsRow>).map((row) => ({
      month: kstMonth(row.month),
      bidCount: row.bid_count,
      awardedCount: row.awarded_count,
      belowFloorCount: row.below_floor_count,
      averageAwardCount: canonicalDecimal(row.average_award_count, AVERAGE_SCALE),
    }));
  }

  async nextRanks(
    transaction: TransactionHandle,
    supplierPartyId: bigint,
    build: FirmPeriodBuildScope,
    limit: number,
  ): Promise<readonly NextRankRecord[]> {
    const database = transactionDatabase(transaction) as AuctionReadDatabase;
    const result = await database.execute(nextRanksQuery(scopeOf(supplierPartyId, build), limit));
    return (result as unknown as ReadonlyArray<NextRankRow>).map((row) => ({
      openedOn: kstDate(row.opened_on),
      organizationLabel: row.organization_label,
      title: row.title,
      rosterSize: row.roster_size,
      amounts: amountsOf(row),
      ownRate: rate(row.bid_base_rate),
      awardedRate: rate(row.awarded_bid_rate),
    }));
  }
}
