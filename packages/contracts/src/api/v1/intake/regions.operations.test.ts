import { describe, expect, test } from "bun:test";

import { operationBudgets } from "../../../operations/operation-budgets";
import { publicHttpOperationRegistry } from "../../registry";
import { intakeRegionsQuerySchema, intakeRegionsV1Operations } from "./regions.operations";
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
  test("공개 registry가 한 번만 갖고 list 등급이며 intake 아래 입력 없이도 부르는 경로다", () => {
    expect(publicHttpOperationRegistry.filter((entry) => entry.operationId === "getIntakeRegionCounts")).toHaveLength(1);
    expect(operationBudgets.getIntakeRegionCounts?.tier).toBe("list");
    expect(operation.openApiPath).toBe("/api/v1/intake/regions");
    expect(operation.problemStatuses).toEqual([400, 401, 500, 503]);
    expect(operation.querySchema.parse(undefined)).toEqual({});
  });

  test("담은 결과 수집의 범위는 include=collected로 물은 요청에만 싣고 모르는 덧붙임 값은 받지 않는다(#1344)", () => {
    expect(intakeRegionsQuerySchema.parse({ include: "collected" })).toEqual({ include: ["collected"] });
    expect(intakeRegionsQuerySchema.safeParse({ include: "lineage" }).success).toBe(false);
    const collected = { resultsThrough: "2026-12-14T00:55:12.345Z", publicationsAfterBuild: 3 };
    const withCollected = { ...response, meta: { ...response.meta, collected } };
    expect(intakeRegionsV1ResponseSchema.parse(withCollected).meta.collected).toEqual(collected);
    expect(intakeRegionsV1ResponseSchema.parse({ ...response, meta: { ...response.meta, collected: null } }).meta.collected).toBeNull();
    // build만 읽은 응답도 담은 시각을 말하고, 끝난 발행이 하나도 없으면 시각만 null이다.
    const none = { resultsThrough: null, publicationsAfterBuild: 0 };
    expect(intakeRegionsV1ResponseSchema.parse({ ...response, meta: { ...response.meta, collected: none } }).meta.collected).toEqual(none);
  });

  test("합친 통합 전 시도는 include=folded-sidos로 물은 요청에만 싣는다(#1706)", () => {
    expect(intakeRegionsQuerySchema.parse({ include: ["collected", "folded-sidos"] })).toEqual({ include: ["collected", "folded-sidos"] });
    const foldedSidos = [{ sido: region("5", "5", "eat:auction-location-sido", "광주"), openings: 2 }];
    const wire = { ...response, sidos: [{ ...response.sidos[0], foldedSidos }] };
    expect(intakeRegionsV1ResponseSchema.parse(wire).sidos[0]?.foldedSidos).toEqual(foldedSidos);
    expect(intakeRegionsV1ResponseSchema.parse(response).sidos[0]).not.toHaveProperty("foldedSidos");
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
