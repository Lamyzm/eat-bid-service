/** @module 책임: 전국 낙찰 옅은 점 record를 공개 V1 응답(점·품목 칸 건수·달별 가운데·build 계보·기간·표본 수)으로 옮기는 순수 presenter다. */
import type { AwardItemKey, NationalAwardPointsV1Response } from "@eatbid/contracts";

import { instantText, martBuildLineageWire } from "../../../../platform/http/wire";
import type { NationalAwardPointsRecord } from "../../application/national-award-points";
import type { AwardItemCell } from "../../application/national-award-points-reader";

const itemKey = (cell: AwardItemCell): AwardItemKey =>
  cell.kind === "atom" ? { kind: "atom", atom: cell.atom } : { kind: "unrestricted" };

export function toNationalAwardPointsResponse(record: NationalAwardPointsRecord): NationalAwardPointsV1Response {
  return {
    points: record.points.map((point) => ({
      openedAt: instantText(point.openedAt),
      aboveFloorPp: { value: point.aboveFloorPp, unit: "percentage-points" },
    })),
    facets: { items: record.facets.map((facet) => ({ item: itemKey(facet.item), count: facet.count })) },
    monthly: record.monthly === null ? null : record.monthly.map((row) => ({
      item: itemKey(row.item),
      month: row.month,
      medianAboveFloorPp: { value: row.medianAboveFloorPp, unit: "percentage-points" },
      count: row.count,
    })),
    meta: {
      lineage: martBuildLineageWire(record.lineage),
      period: record.bounds === null
        ? null
        : { period: record.period, fromKst: record.bounds.fromKst, throughKst: record.bounds.throughKst },
      sampleCount: record.sampleCount,
    },
  };
}
