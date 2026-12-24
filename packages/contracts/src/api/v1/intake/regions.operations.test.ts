import { describe, expect, test } from "bun:test";

import { operationBudgets } from "../../../operations/operation-budgets";
import { publicHttpOperationRegistry } from "../../registry";
import { intakeRegionsV1Operations } from "./regions.operations";
import { intakeRegionsV1ResponseSchema } from "./regions.response";

const operation = intakeRegionsV1Operations.getIntakeRegionCounts;
const lineage = {
  buildId: "43", sourceReleaseId: "0f5f5d3c-6a1b-4f2e-9c8d-1a2b3c4d5e6f", calcVersion: "mart-r13", computedAt: "2026-12-14T00:40:00Z",
  coverage: null, regionScheme: "eat:auction-location-sigungu",
} as const;
const counts = (notices: number, results: number, openings: number, opened: number) => ({ notices, results, openings, opened });
const region = (codeValueId: string, code: string, scheme: string, label: string) => ({ codeValueId, code, scheme, label });

const response = {
  totals: counts(4, 3, 5, 2),
  sidos: [{
    sido: region("11", "15", "eat:auction-location-sido", "경남"),
    shapeKeys: ["south-gyeongsang"],
    counts: counts(3, 3, 5, 2),
    sigungus: [
      { sigungu: region("531", "653", "eat:auction-location-sigungu", "김해시"), counts: counts(2, 3, 5, 2) },
      { sigungu: region("532", "640", "eat:auction-location-sigungu", "거제시"), counts: counts(0, 0, 0, 0) },
    ],
    unknownSigungu: counts(1, 0, 0, 0),
  }],
  unknownRegion: counts(1, 0, 0, 0),
  nextOpening: null,
  meta: { asOf: "2026-12-14T01:00:00Z", day: "2026-12-14", lineage: { notices: lineage, results: lineage }, calculationVersion: "intake-national-1" },
};

describe("getIntakeRegionCounts operation 계약(#1182)", () => {
  test("공개 registry가 한 번만 갖고 list 등급이며 intake 아래 입력 없는 경로다", () => {
    expect(publicHttpOperationRegistry.filter((entry) => entry.operationId === "getIntakeRegionCounts")).toHaveLength(1);
    expect(operationBudgets.getIntakeRegionCounts?.tier).toBe("list");
    expect(operation.openApiPath).toBe("/api/v1/intake/regions");
    expect(operation.problemStatuses).toEqual([401, 500, 503]);
  });

  test("시도마다 0건인 시군구까지 싣고, 번역하지 못한 지역은 따로 남긴다", () => {
    expect(intakeRegionsV1ResponseSchema.parse(response)).toEqual(response);
    const { unknownRegion: _unknownRegion, ...withoutUnknown } = response;
    expect(intakeRegionsV1ResponseSchema.safeParse(withoutUnknown).success).toBe(false);
  });

  test("오늘 개찰이 없는 날은 다음 개찰일과 그날 공고 수를 싣는다", () => {
    const holiday = { ...response, nextOpening: { day: "2026-12-16", openings: 812 } };
    expect(intakeRegionsV1ResponseSchema.parse(holiday).nextOpening).toEqual({ day: "2026-12-16", openings: 812 });
  });
});
