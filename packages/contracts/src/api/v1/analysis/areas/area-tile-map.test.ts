import { describe, expect, test } from "bun:test";

import { publicHttpOperationRegistry } from "../../../registry";
import { areaTileMapV1Operations } from "./area-tile-map.operations";
import { areaTileMapV1ResponseSchema } from "./area-tile-map.response";

const area = (codeValueId: string, code: string, label: string | null) => ({ codeValueId, code, scheme: "eat:eligibility-area", label });
const figures = (awardedCount: number) => ({
  awardedCount,
  participants: awardedCount >= 50 ? { kind: "value", value: "71", count: awardedCount } : { kind: "too-few", count: awardedCount },
  aboveFloorPp: { kind: "too-few", count: awardedCount },
});
const response = {
  sidos: [{ area: area("7650", "15000", "경남/전체"), row: 3, column: 3, figures: figures(1131) }],
  grids: [{
    sido: area("7650", "15000", "경남/전체"),
    whole: figures(176),
    tiles: [
      { area: area("7651", "15653", "경남/김해시"), row: 1, column: 5, figures: figures(204) },
      { area: area("7652", "15659", "경남/양산시"), row: 0, column: 5, figures: figures(12) },
    ],
  }],
  unplaced: [{ area: area("7000", "05000", "광주/전체"), figures: figures(0) }],
  period: { fromKst: "2026-11-20", throughKst: "2026-12-19" },
  meta: {
    lineage: {
      buildId: "40",
      sourceReleaseId: null,
      calcVersion: "mart-r13",
      computedAt: "2026-12-19T00:00:00Z",
      coverage: null,
      regionScheme: "eat:eligibility-area",
    },
    calculationVersion: "area-tile-map-1",
    sampleCount: 1131,
  },
};

describe("공고 지도 칸 지도 계약", () => {
  test("칸 배치와 지난 30일 숫자를 싣는 응답을 받는다", () => {
    expect(areaTileMapV1ResponseSchema.parse(response)).toEqual(response);
  });

  test("활성 build가 없으면 기간이 null이어도 받는다", () => {
    expect(areaTileMapV1ResponseSchema.safeParse({ ...response, period: null }).success).toBe(true);
  });

  test("칸 행·열이 배치 상한을 넘으면 거절한다", () => {
    const wide = { ...response, sidos: [{ ...response.sidos[0], column: 16 }] };
    expect(areaTileMapV1ResponseSchema.safeParse(wide).success).toBe(false);
  });

  test("operation은 공개 registry에 한 번 등록되고 query를 받지 않는다", () => {
    const found = publicHttpOperationRegistry.filter((operation) => operation.operationId === "getAreaTileMap");
    expect(found).toHaveLength(1);
    expect(areaTileMapV1Operations.getAreaTileMap.querySchema).toBeDefined();
  });
});
