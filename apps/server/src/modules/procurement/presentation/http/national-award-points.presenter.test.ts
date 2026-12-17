import { describe, expect, test } from "bun:test";
import { nationalAwardPointsV1ResponseSchema } from "@eatbid/contracts";
import { Temporal } from "@eatbid/domain";

import type { NationalAwardPointsRecord } from "../../application/national-award-points";
import { kstDate } from "../../domain/kst-day";
import { kstMonth } from "../../domain/kst-month";
import { percentagePointDifference } from "../../domain/percentage-point-difference";
import { toNationalAwardPointsResponse } from "./national-award-points.presenter";

const record: NationalAwardPointsRecord = {
  period: "6m",
  lineage: {
    buildId: 9_007_199_254_740_993n,
    sourceReleaseId: "00000000-0000-4000-9000-000000000931",
    calcVersion: "eligibility-round-1",
    computedAt: Temporal.Instant.from("2026-12-14T03:05:00Z"),
    coverage: "complete",
    regionScheme: "eat:eligibility-area",
  },
  bounds: { fromKst: kstDate("2026-06-15"), throughKst: kstDate("2026-12-14") },
  points: [{ openedAt: Temporal.Instant.from("2026-12-01T02:00:00Z"), aboveFloorPp: percentagePointDifference("-0.1000") }],
  facets: [{ item: { kind: "atom", atom: "육류" }, count: 1 }, { item: { kind: "unrestricted" }, count: 0 }],
  monthly: [{ item: { kind: "unrestricted" }, month: kstMonth("2026-12"), medianAboveFloorPp: percentagePointDifference("0.2500"), count: 2 }],
  sampleCount: 3,
};

describe("전국 낙찰 옅은 점 presenter", () => {
  test("점·품목 칸·달별 가운데·계보·기간·표본 수를 계약 꼴 그대로 옮기고 큰 build 번호를 잃지 않는다", () => {
    const response = toNationalAwardPointsResponse(record);
    expect(nationalAwardPointsV1ResponseSchema.parse(response)).toEqual(response);
    expect(response).toEqual({
      points: [{ openedAt: "2026-12-01T02:00:00Z", aboveFloorPp: { value: "-0.1000", unit: "percentage-points" } }],
      facets: { items: [{ item: { kind: "atom", atom: "육류" }, count: 1 }, { item: { kind: "unrestricted" }, count: 0 }] },
      monthly: [{ item: { kind: "unrestricted" }, month: "2026-12", medianAboveFloorPp: { value: "0.2500", unit: "percentage-points" }, count: 2 }],
      meta: {
        lineage: {
          buildId: "9007199254740993",
          sourceReleaseId: "00000000-0000-4000-9000-000000000931",
          calcVersion: "eligibility-round-1",
          computedAt: "2026-12-14T03:05:00Z",
          coverage: "complete",
          regionScheme: "eat:eligibility-area",
        },
        period: { period: "6m", fromKst: "2026-06-15", throughKst: "2026-12-14" },
        sampleCount: 3,
      },
    });
  });

  test("활성 build가 없으면 계보 칸이 모두 null이고 기간이 null이며 달별을 요청하지 않았으면 null이다", () => {
    const response = toNationalAwardPointsResponse({ ...record, lineage: null, bounds: null, points: [], monthly: null, sampleCount: 0 });
    expect(nationalAwardPointsV1ResponseSchema.parse(response)).toEqual(response);
    expect(response.meta).toEqual({
      lineage: { buildId: null, sourceReleaseId: null, calcVersion: null, computedAt: null, coverage: null, regionScheme: null },
      period: null,
      sampleCount: 0,
    });
    expect(response.monthly).toBeNull();
  });
});
