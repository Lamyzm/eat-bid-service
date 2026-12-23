import { describe, expect, test } from "bun:test";

import { operationBudgets } from "../../../operations/operation-budgets";
import { publicHttpOperationRegistry } from "../../registry";
import { intakeOpeningsV1Operations } from "./openings.operations";
import { intakeOpeningsV1ResponseSchema } from "./openings.response";

const operation = intakeOpeningsV1Operations.getIntakeOpenings;
const meta = {
  asOf: "2026-12-12T01:00:00Z",
  lineage: {
    buildId: "43", sourceReleaseId: "0f5f5d3c-6a1b-4f2e-9c8d-1a2b3c4d5e6f", calcVersion: "mart-r13", computedAt: "2026-12-12T00:40:00Z",
    coverage: null, regionScheme: "eat:auction-location-sigungu",
  },
  calculationVersion: "intake-openings-1",
} as const;

describe("getIntakeOpenings operation 계약(#1243)", () => {
  test("공개 registry가 한 번만 갖고 list 등급이며 intake 아래 입력 없는 경로다", () => {
    expect(publicHttpOperationRegistry.filter((entry) => entry.operationId === "getIntakeOpenings")).toHaveLength(1);
    expect(operationBudgets.getIntakeOpenings?.tier).toBe("list");
    expect(operation.openApiPath).toBe("/api/v1/intake/openings");
    expect(operation.problemStatuses).toEqual([401, 500, 503]);
  });

  test("개찰 날·오늘인지·공고 수·오늘 수집과 같은 시도별 건수를 싣고, 창 안에 개찰이 없으면 없음이다", () => {
    const rows = {
      kind: "rows",
      day: "2026-12-14",
      today: false,
      total: 3567,
      bySido: {
        sidos: [{ sido: { codeValueId: "11", code: "48", scheme: "eat:auction-location-sido", label: "경남" }, shapeKeys: ["south-gyeongsang"], count: 3566 }],
        unknownRegionCount: 1,
      },
      meta,
    };
    expect(intakeOpeningsV1ResponseSchema.parse(rows)).toEqual(rows);
    // 시도 줄은 지도 도형 키를 함께 싣는다(오늘 수집의 시도별 건수와 같은 꼴).
    expect(intakeOpeningsV1ResponseSchema.safeParse({ ...rows, bySido: { sidos: [{ sido: rows.bySido.sidos[0]?.sido, count: 1 }], unknownRegionCount: 0 } }).success)
      .toBe(false);
    expect(intakeOpeningsV1ResponseSchema.parse({ kind: "none", meta }).kind).toBe("none");
    expect(intakeOpeningsV1ResponseSchema.safeParse({ kind: "none", meta, total: 0 }).success).toBe(false);
  });
});
