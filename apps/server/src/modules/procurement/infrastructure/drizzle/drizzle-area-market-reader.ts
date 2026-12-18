/**
 * @module 책임: 심화 분석 지역 port를 활성 `eligibility_round` build의 SQL(`area-market-queries.ts`)로 구현하고 행을 application record로 옮긴다.
 *
 * 활성 build는 계보를 한 번 읽어 고정하고 그 build id를 모든 문장에 넘긴다(`AreaBuild`) — 문장마다 활성 build를 고르면 그 사이 활성화가 끼어
 * 요약과 조건 칸이 다른 build를 본다.
 */
import { bidRate, canonicalDecimal, ratio, type BidRate, type Temporal } from "@eatbid/domain";
import { sql, type SQL } from "drizzle-orm";

import { instantOf } from "../../../account/infrastructure/drizzle/account-sql";
import type {
  AreaAxisCounts,
  AreaBaseAmountBand,
  AreaBuild,
  AreaCatalogRecord,
  AreaConditions,
  AreaDistributionRecord,
  AreaFacetCountsRecord,
  AreaMarketReader,
  AreaMedianSample,
  AreaNumbersRecord,
  AreaOrganizationRecord,
  AreaPartyBidRecord,
  AreaPeriod,
  AreaPeriodSummaryRecord,
  AreaReferenceRecord,
  AreaScope,
  AreaWinnerRecord,
  NationalAreasRead,
} from "../../application/area-market-reader";
import type { CodeReferenceRecord } from "../../application/auction-reader";
import { kstDate } from "../../domain/kst-day";
import { percentagePointDifference, type PercentagePointDifference } from "../../domain/percentage-point-difference";
import {
  areaDistributionQuery,
  areaFacetCountsQuery,
  areaNumbersQuery,
  areaOrganizationsQuery,
  areaPartyBidsQuery,
  areaWinnersQuery,
} from "./area-market-queries";
import {
  areaCatalogQuery,
  areaOpenCountsQuery,
  areaPeriodSummariesQuery,
  areaReferencesQuery,
  nationalAreasQuery,
} from "./area-market-national-queries";
import type { AuctionReadDatabase } from "./drizzle-auction-reader";
import { boundsCte, ELIGIBILITY_ROUND } from "./drizzle-award-points-reader";
import { readActiveMartBuildAsOf, readActiveMartBuildLineage } from "./drizzle-mart-build-reader";
import { bigintValue, observedLabel } from "./postgres-row-values";

async function rowsOf<Row>(database: AuctionReadDatabase, query: SQL): Promise<Row[]> {
  const result = await database.execute(query);
  return Array.isArray(result) ? result as Row[] : [];
}

const ppOf = (text: string | null): PercentagePointDifference | null => text === null ? null : percentagePointDifference(text);
const decimalOf = (text: string | null) => text === null ? null : canonicalDecimal(text, 1);

function sample<Value>(value: Value | null, count: number): AreaMedianSample<Value> {
  return { value: count === 0 ? null : value, count };
}

type CodeRow = Readonly<{ code_value_id: string; code: string; scheme: string; label: string | null }>;

function codeOf(row: CodeRow): CodeReferenceRecord {
  return { codeValueId: bigintValue(row.code_value_id), code: row.code, scheme: row.scheme, label: observedLabel(row.label) };
}

type AxisRow = Readonly<{ axis: string; key: string | null; count: number; label: string | null }>;

function axisOf<Key>(rows: readonly AxisRow[], axis: string, key: (text: string) => Key): AreaAxisCounts<Key> {
  const own = rows.filter((row) => row.axis === axis);
  return {
    options: own.flatMap((row) => row.key === null ? [] : [{ key: key(row.key), label: observedLabel(row.label), count: row.count }]),
    withoutAxis: own.reduce((sum, row) => sum + row.count, 0),
  };
}


export class DrizzleAreaMarketReader implements AreaMarketReader {
  constructor(private readonly database: AuctionReadDatabase) {}

  async findAreas(areaIds: readonly bigint[]): Promise<ReadonlyMap<bigint, AreaReferenceRecord>> {
    if (areaIds.length === 0) return new Map();
    const rows = await rowsOf<CodeRow & { sido_id: string | null; sido_code: string | null; sido_label: string | null }>(
      this.database, areaReferencesQuery(areaIds));
    return new Map(rows.map((row) => {
      const area = codeOf(row);
      const sido = row.sido_id === null || row.sido_code === null
        ? null
        : codeOf({ code_value_id: row.sido_id, code: row.sido_code, scheme: row.scheme, label: row.sido_label });
      return [area.codeValueId, { area, sido, wholeSido: sido?.codeValueId === area.codeValueId }];
    }));
  }

  async activeBuild(): Promise<AreaBuild | null> {
    const lineage = await readActiveMartBuildLineage(this.database, ELIGIBILITY_ROUND);
    if (lineage === null) return null;
    const asOf = await readActiveMartBuildAsOf(this.database, ELIGIBILITY_ROUND);
    const [dates] = await rowsOf<{ from_12m: string; from_6m: string; through: string }>(this.database, sql`
      with ${boundsCte(lineage.buildId)}
      select to_char(bounds.from_12m, 'YYYY-MM-DD') as from_12m, to_char(bounds.from_6m, 'YYYY-MM-DD') as from_6m,
             to_char(bounds.through, 'YYYY-MM-DD') as through
        from bounds`);
    // 계보를 읽은 뒤 build가 회수됐다. 다른 build를 섞지 않고 아직 없는 상태로 낸다.
    if (dates === undefined || asOf === null) return null;
    const through = kstDate(dates.through);
    return {
      lineage,
      asOf,
      bounds: { "12m": { fromKst: kstDate(dates.from_12m), throughKst: through }, "6m": { fromKst: kstDate(dates.from_6m), throughKst: through } },
    };
  }

  async numbers(scope: AreaScope): Promise<AreaNumbersRecord> {
    const [row] = await rowsOf<Readonly<{
      auction_count: number; organization_count: number; pp_count: number; pp_median: string | null;
      participant_sample: number; participant_median: string | null; bid_count: number; below_floor_bid_count: number;
      below_floor_rounds: number; joint_area_count: number; with_whole_sido_count: number;
    }>>(this.database, areaNumbersQuery(scope));
    if (row === undefined) throw new Error("Area numbers query returned no row");
    return {
      auctionCount: row.auction_count,
      organizationCount: row.organization_count,
      aboveFloorPp: sample(ppOf(row.pp_median), row.pp_count),
      participants: sample(decimalOf(row.participant_median), row.participant_sample),
      belowFloor: {
        // 비율은 정확한 분수를 소수 여섯째 자리에서 반올림한다(ratio 계약 자릿수). 분모가 0이면 없음이다.
        ratio: row.bid_count === 0 ? null : ratio(canonicalDecimal(ratioText(row.below_floor_bid_count, row.bid_count), 6)),
        belowFloorBidCount: row.below_floor_bid_count,
        bidCount: row.bid_count,
        count: row.below_floor_rounds,
      },
      jointAreaCount: row.joint_area_count,
      withWholeSidoCount: row.with_whole_sido_count,
    };
  }

  async facetCounts(scope: AreaScope): Promise<AreaFacetCountsRecord> {
    const rows = await rowsOf<AxisRow>(this.database, areaFacetCountsQuery(scope));
    const period = (name: AreaPeriod) => rows.find((row) => row.axis === "period" && row.key === name)?.count ?? 0;
    return {
      periods: { "12m": period("12m"), "6m": period("6m") },
      awardMethods: axisOf(rows, "award-method", bigintValue),
      floorRates: axisOf(rows, "floor-rate", (text): BidRate => bidRate(canonicalDecimal(text, 3))),
      items: axisOf(rows, "item", bigintValue),
      baseAmountBands: axisOf(rows, "base-amount", (text) => text as AreaBaseAmountBand),
    };
  }

  async distribution(scope: AreaScope, edges: readonly PercentagePointDifference[]): Promise<AreaDistributionRecord> {
    const rows = await rowsOf<Readonly<{ kind: string; key: string; count: number; pp_count: number | null; pp_median: string | null }>>(
      this.database, areaDistributionQuery(scope, edges));
    const binCounts = Array.from({ length: edges.length + 1 }, () => 0);
    for (const row of rows.filter((candidate) => candidate.kind === "bin")) binCounts[Number(row.key)] = row.count;
    return {
      binCounts,
      sampleCount: binCounts.reduce((sum, count) => sum + count, 0),
      months: rows.filter((row) => row.kind === "month").map((row) => ({
        month: row.key,
        auctionCount: row.count,
        aboveFloorPp: sample(ppOf(row.pp_median), row.pp_count ?? 0),
      })),
    };
  }

  async organizations(scope: AreaScope, limit: number): Promise<readonly AreaOrganizationRecord[]> {
    const rows = await rowsOf<Readonly<{
      organization_id: string; auction_count: number; awarded_count: number; last_opened_at: string; label: string | null;
    }>>(this.database, areaOrganizationsQuery(scope, limit));
    return rows.map((row) => ({
      organizationId: bigintValue(row.organization_id),
      label: observedLabel(row.label),
      auctionCount: row.auction_count,
      awardedCount: row.awarded_count,
      lastOpenedAt: instantOf(row.last_opened_at),
    }));
  }

  async winners(scope: AreaScope, limit: number): Promise<readonly AreaWinnerRecord[]> {
    const rows = await rowsOf<Readonly<{ supplier_party_id: string; won_count: number; last_won_at: string; label: string | null }>>(
      this.database, areaWinnersQuery(scope, limit));
    return rows.map((row) => ({
      supplierPartyId: bigintValue(row.supplier_party_id),
      label: observedLabel(row.label),
      wonCount: row.won_count,
      lastWonAt: instantOf(row.last_won_at),
    }));
  }

  async national(build: AreaBuild, period: AreaPeriod, conditions: AreaConditions): Promise<NationalAreasRead> {
    const rows = await rowsOf<Readonly<{
      kind: string; key: string | null; auction_count: number; pp_count: number | null; pp_median: string | null;
      participant_sample: number | null; participant_median: string | null; awarded_count: number | null;
    }>>(this.database, nationalAreasQuery(build.lineage.buildId, period, conditions));
    return {
      areas: rows.filter((row) => row.kind === "area" && row.key !== null).map((row) => ({
        areaId: bigintValue(row.key!),
        auctionCount: row.auction_count,
        aboveFloorPp: sample(ppOf(row.pp_median), row.pp_count ?? 0),
        participants: sample(decimalOf(row.participant_median), row.participant_sample ?? 0),
        awardedCount: row.awarded_count ?? 0,
      })),
      sidos: rows.filter((row) => row.kind === "sido" && row.key !== null).map((row) => ({
        sidoId: bigintValue(row.key!),
        auctionCount: row.auction_count,
        participants: sample(decimalOf(row.participant_median), row.participant_sample ?? 0),
        awardedCount: row.awarded_count ?? 0,
        aboveFloorPp: sample(ppOf(row.pp_median), row.pp_count ?? 0),
      })),
      totalAuctionCount: rows.find((row) => row.kind === "total")?.auction_count ?? 0,
      totalAwardedCount: rows.find((row) => row.kind === "total")?.awarded_count ?? 0,
    };
  }

  async catalog(asOf: Temporal.Instant): Promise<AreaCatalogRecord> {
    const rows = await rowsOf<CodeRow & { prefix: string; whole: boolean; shape_keys: readonly string[] | null }>(
      this.database, areaCatalogQuery(asOf.toString()));
    const wholes = new Map(rows.filter((row) => row.whole).map((row) => [row.prefix, row]));
    const groups = [...wholes.values()].map((whole) => ({
      sido: codeOf(whole),
      shapeKeys: whole.shape_keys ?? [],
      parts: rows.filter((row) => !row.whole && row.prefix === whole.prefix).map(codeOf),
    }));
    return { groups, ungrouped: rows.filter((row) => !row.whole && !wholes.has(row.prefix)).map(codeOf) };
  }

  async periodSummaries(build: AreaBuild, period: AreaPeriod, areaIds: readonly bigint[]): Promise<readonly AreaPeriodSummaryRecord[]> {
    if (areaIds.length === 0) return [];
    const rows = await rowsOf<Readonly<{ area_id: string; auction_count: number; pp_count: number; pp_median: string | null }>>(
      this.database, areaPeriodSummariesQuery(build.lineage.buildId, period, areaIds));
    return rows.map((row) => ({
      areaId: bigintValue(row.area_id),
      auctionCount: row.auction_count,
      aboveFloorPp: sample(ppOf(row.pp_median), row.pp_count),
    }));
  }

  async openCounts(areaIds: readonly bigint[], asOf: Temporal.Instant) {
    if (areaIds.length === 0) return [];
    const rows = await rowsOf<Readonly<{ area_id: string; organization_id: string; count: number }>>(
      this.database, areaOpenCountsQuery(areaIds, asOf.toString()));
    return rows.map((row) => ({ areaId: bigintValue(row.area_id), organizationId: bigintValue(row.organization_id), count: row.count }));
  }

  async partyBids(scope: AreaScope, supplierPartyIds: readonly bigint[], limit: number): Promise<readonly AreaPartyBidRecord[]> {
    if (supplierPartyIds.length === 0) return [];
    const rows = await rowsOf<Readonly<{
      supplier_party_id: string; auction_attempt_id: string; opened_at: string; above_floor_pp: string | null; won: boolean;
    }>>(this.database, areaPartyBidsQuery(scope, supplierPartyIds, limit));
    return rows.map((row) => ({
      supplierPartyId: bigintValue(row.supplier_party_id),
      auctionAttemptId: bigintValue(row.auction_attempt_id),
      openedAt: instantOf(row.opened_at),
      aboveFloorPp: ppOf(row.above_floor_pp),
      won: row.won,
    }));
  }
}

/** 분자÷분모를 소수 여섯째 자리에서 반올림(반 올림)한 글이다. 정수 셈이라 이진 근사가 없다. */
export function ratioText(numerator: number, denominator: number): string {
  const scaled = (BigInt(numerator) * 2_000_000n + BigInt(denominator)) / (2n * BigInt(denominator));
  const text = scaled.toString().padStart(7, "0");
  return `${text.slice(0, -6)}.${text.slice(-6)}`;
}

