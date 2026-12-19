/** @module 책임: 공고 지도 칸 지도 port를 활성 `eligibility_round` build와 `core.code_value_tile`의 SQL로 구현하고 행을 application record로 옮긴다. */
import { canonicalDecimal } from "@eatbid/domain";
import type { SQL } from "drizzle-orm";

import type { AreaMedianSample } from "../../application/area-market-reader";
import type {
  AreaTileCodeRecord,
  AreaTileMapReader,
  AreaTileNumbersRecord,
  AreaTilePlacementRecord,
  AreaTileRecentRead,
} from "../../application/area-tile-map-reader";
import type { MartBuildLineage } from "../../application/mart-build-lineage";
import { kstDate } from "../../domain/kst-day";
import { percentagePointDifference } from "../../domain/percentage-point-difference";
import { areaTileCodesQuery, areaTileRecentQuery } from "./area-tile-map-queries";
import type { AuctionReadDatabase } from "./drizzle-auction-reader";
import { ELIGIBILITY_ROUND } from "./drizzle-award-points-reader";
import { readActiveMartBuildLineage } from "./drizzle-mart-build-reader";
import { bigintValue, observedLabel } from "./postgres-row-values";

async function rowsOf<Row>(database: AuctionReadDatabase, query: SQL): Promise<Row[]> {
  const result = await database.execute(query);
  return Array.isArray(result) ? result as Row[] : [];
}

function sample<Value>(value: Value | null, count: number): AreaMedianSample<Value> {
  return { value: count === 0 ? null : value, count };
}

type RecentRow = Readonly<{
  kind: string; key: string | null; awarded_count: number; pp_count: number | null; pp_median: string | null;
  participant_sample: number | null; participant_median: string | null; from_kst: string | null; through_kst: string | null;
}>;

function numbersOf(row: RecentRow): AreaTileNumbersRecord {
  return {
    awardedCount: row.awarded_count,
    participants: sample(row.participant_median === null ? null : canonicalDecimal(row.participant_median, 1), row.participant_sample ?? 0),
    aboveFloorPp: sample(row.pp_median === null ? null : percentagePointDifference(row.pp_median), row.pp_count ?? 0),
  };
}

type PlacementJson = Readonly<{ layout: string; row: number; column: number }>;

type CodeRow = Readonly<{
  code_value_id: string; code: string; scheme: string; whole: boolean; label: string | null; placements: readonly PlacementJson[];
}>;

function placementsOf(value: readonly PlacementJson[]): AreaTilePlacementRecord[] {
  return value.map((placement) => ({ layout: placement.layout, row: placement.row, column: placement.column }));
}

export class DrizzleAreaTileMapReader implements AreaTileMapReader {
  constructor(private readonly database: AuctionReadDatabase) {}

  activeLineage(): Promise<MartBuildLineage | null> {
    return readActiveMartBuildLineage(this.database, ELIGIBILITY_ROUND);
  }

  async recentAwarded(buildId: bigint): Promise<AreaTileRecentRead | null> {
    const rows = await rowsOf<RecentRow>(this.database, areaTileRecentQuery(buildId));
    const total = rows.find((row) => row.kind === "total");
    // 계보를 읽은 뒤 build가 회수됐다. 기간을 지어내지 않고 아직 없는 상태로 낸다.
    if (total === undefined || total.from_kst === null || total.through_kst === null) return null;
    const keyed = (kind: string) => new Map(
      rows.filter((row) => row.kind === kind && row.key !== null).map((row) => [bigintValue(row.key!), numbersOf(row)] as const));
    return {
      period: { fromKst: kstDate(total.from_kst), throughKst: kstDate(total.through_kst) },
      areas: keyed("area"),
      sidos: keyed("sido"),
      totalAwardedCount: total.awarded_count,
    };
  }

  async codes(): Promise<readonly AreaTileCodeRecord[]> {
    const rows = await rowsOf<CodeRow>(this.database, areaTileCodesQuery());
    return rows.map((row) => ({
      area: { codeValueId: bigintValue(row.code_value_id), code: row.code, scheme: row.scheme, label: observedLabel(row.label) },
      wholeSido: row.whole,
      placements: placementsOf(row.placements),
    }));
  }
}
