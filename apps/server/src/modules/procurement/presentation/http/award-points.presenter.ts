/** @module 책임: 참가제한지역 낙찰 점 record를 공개 V1 응답(점·조건 칸 건수·build 계보·기간)으로 옮기는 순수 presenter다. */
import { moneyCodec, type AwardPointsV1Response } from "@eatbid/contracts";
import { z } from "zod";

import { bidRateWire, bigintText, instantText, martBuildLineageWire } from "../../../../platform/http/wire";
import type { AreaAwardPointsRecord } from "../../application/award-points";

const PERIODS = ["12m", "6m"] as const;

export function toAwardPointsResponse(record: AreaAwardPointsRecord): AwardPointsV1Response {
  const bounds = record.bounds?.[record.period] ?? null;
  return {
    points: record.points.map((point) => ({
      auctionId: bigintText(point.auctionAttemptId),
      organizationId: bigintText(point.organizationId),
      openedAt: instantText(point.openedAt),
      aboveFloorPp: { value: point.aboveFloorPp, unit: "percentage-points" },
      baseAmount: point.baseAmount === null ? null : z.encode(moneyCodec, point.baseAmount),
      floorRate: bidRateWire(point.floorRate),
    })),
    facets: {
      periods: PERIODS.map((period) => ({ period, count: record.periods[period] })),
      floorRate: record.floorRate === null ? null : {
        value: bidRateWire(record.floorRate.value),
        applied: record.floorRate.applied,
        ifToggled: record.floorRate.ifToggled,
      },
      baseAmount: record.baseAmount === null ? null : {
        min: z.encode(moneyCodec, record.baseAmount.min),
        max: z.encode(moneyCodec, record.baseAmount.max),
        applied: record.baseAmount.applied,
        ifToggled: record.baseAmount.ifToggled,
      },
    },
    meta: {
      lineage: martBuildLineageWire(record.lineage),
      period: bounds === null ? null : { period: record.period, fromKst: bounds.fromKst, throughKst: bounds.throughKst },
      sampleCount: record.periods[record.period],
    },
  };
}
