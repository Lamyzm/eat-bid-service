/**
 * @module 책임: 전국 낙찰 옅은 점(`listNationalAwardPoints`) — 요청의 품목·지역 거름을 reader 조건으로 바꾸고, 한 build에서 읽은 점·품목 칸
 * 건수·달별 가운데를 화면 순서(원자 여덟 뒤 제한 없음, 0건 칸 포함)로 고르는 use case를 소유한다(#998, #1044).
 */
import { AUCTION_ITEM_ATOMS, maxNationalAwardPoints, type AuctionItemAtom } from "@eatbid/contracts";
import { Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import type { AwardPointPeriod, AwardPointPeriodBounds } from "./award-points-reader";
import { ProcurementDependencyUnavailable } from "./failures";
import type { MartBuildLineage } from "./mart-build-lineage";
import type {
  AwardItemCell,
  NationalAwardFacetRecord,
  NationalAwardItemFilter,
  NationalAwardMonthlyRecord,
  NationalAwardPointRecord,
  NationalAwardPointsReader,
} from "./national-award-points-reader";

export interface ListNationalAwardPointsInput {
  readonly period: AwardPointPeriod;
  /** null이면 전국이다. */
  readonly areaCodeValueIds: readonly bigint[] | null;
  readonly items: readonly AuctionItemAtom[] | null;
  readonly itemUnrestricted: "include" | "only" | null;
  readonly monthly: boolean;
}

/** 응답 한 장이다. 활성 build가 없으면 계보·기간이 null이고 점이 없으며 칸 건수가 모두 0이다. */
export interface NationalAwardPointsRecord {
  readonly period: AwardPointPeriod;
  readonly lineage: MartBuildLineage | null;
  readonly bounds: AwardPointPeriodBounds | null;
  /** 개찰 이른 순이다. */
  readonly points: readonly NationalAwardPointRecord[];
  /** 원자 여덟(계약 순서) 뒤 제한 없음 하나, 언제나 아홉 칸이다. */
  readonly facets: readonly NationalAwardFacetRecord[];
  readonly monthly: readonly NationalAwardMonthlyRecord[] | null;
  readonly sampleCount: number;
}

const CELLS: readonly AwardItemCell[] = [
  ...AUCTION_ITEM_ATOMS.map((atom) => ({ kind: "atom", atom }) as const),
  { kind: "unrestricted" },
];

const cellKey = (cell: AwardItemCell): string => cell.kind === "atom" ? `atom:${cell.atom}` : "unrestricted";

/**
 * 요청 꼴을 거름으로 바꾼다. `itemUnrestricted=include`는 "고른 원자와 함께"라 원자를 고르지 않았으면(=모든 품목) 하는 일이 없다 — 모든
 * 품목이 이미 제한 없음 공고를 담는다. `only`와 원자를 함께 보내는 꼴은 계약이 막는다.
 */
export function nationalAwardItemFilter(
  items: readonly AuctionItemAtom[] | null,
  itemUnrestricted: "include" | "only" | null,
): NationalAwardItemFilter {
  if (itemUnrestricted === "only") return { kind: "cells", atoms: [], unrestricted: true };
  if (items === null || items.length === 0) return { kind: "all" };
  return { kind: "cells", atoms: [...new Set(items)], unrestricted: itemUnrestricted === "include" };
}

/** 칸 순서는 화면 칩 순서(계약 `AUCTION_ITEM_ATOMS`, 마지막 제한 없음)다. 달은 이른 순이다. */
function orderedMonthly(rows: readonly NationalAwardMonthlyRecord[]): NationalAwardMonthlyRecord[] {
  const rank = new Map(CELLS.map((cell, index) => [cellKey(cell), index]));
  return [...rows].sort((left, right) =>
    (rank.get(cellKey(left.item)) ?? CELLS.length) - (rank.get(cellKey(right.item)) ?? CELLS.length)
    || left.month.localeCompare(right.month));
}

export class ListNationalAwardPoints {
  /** `limit`은 계약 상한이 기본이다. 시험이 작은 상한으로 표본 경로를 밟도록 주입할 수 있다. */
  constructor(private readonly reader: NationalAwardPointsReader, private readonly limit: number = maxNationalAwardPoints) {}

  execute(input: ListNationalAwardPointsInput): Effect.Effect<NationalAwardPointsRecord, ProcurementDependencyUnavailable> {
    return Effect.tryPromise({
      try: () => this.read(input),
      catch: (cause) => new ProcurementDependencyUnavailable(cause),
    });
  }

  private async read(input: ListNationalAwardPointsInput): Promise<NationalAwardPointsRecord> {
    const read = await this.reader.read({
      period: input.period,
      areaCodeValueIds: input.areaCodeValueIds,
      itemFilter: nationalAwardItemFilter(input.items, input.itemUnrestricted),
      monthly: input.monthly,
      limit: this.limit,
    });
    if (read.kind === "no-build") {
      return {
        period: input.period,
        lineage: null,
        bounds: null,
        points: [],
        facets: CELLS.map((item) => ({ item, count: 0 })),
        monthly: input.monthly ? [] : null,
        sampleCount: 0,
      };
    }
    const counts = new Map(read.facets.map((facet) => [cellKey(facet.item), facet.count]));
    return {
      period: input.period,
      lineage: read.lineage,
      bounds: read.bounds,
      points: [...read.points].sort((left, right) => Temporal.Instant.compare(left.openedAt, right.openedAt)),
      facets: CELLS.map((item) => ({ item, count: counts.get(cellKey(item)) ?? 0 })),
      monthly: read.monthly === null ? null : orderedMonthly(read.monthly),
      sampleCount: read.sampleCount,
    };
  }
}
