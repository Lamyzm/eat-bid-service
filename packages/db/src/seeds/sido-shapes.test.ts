import { describe, expect, test } from "bun:test";
import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";

import { AUCTION_LOCATION_SIDO_SCHEME, ELIGIBILITY_AREA_SCHEME, SIDO_SHAPE_SCHEME } from "./code-schemes";
import {
  auctionLocationSidoShapeMappings,
  eligibilitySidoShapeMappings,
  seedSidoShapes,
  SIDO_SHAPE_VALID_FROM,
  sidoShapeCodes,
} from "./sido-shapes";

const dialect = new PgDialect();

async function capture(): Promise<Array<{ sql: string; params: unknown[] }>> {
  const statements: Array<{ sql: string; params: unknown[] }> = [];
  await seedSidoShapes({
    execute: async (query) => {
      const built = dialect.sqlToQuery(query as unknown as SQL);
      statements.push({ sql: built.sql, params: built.params });
    },
  });
  return statements;
}

describe("시도 지도 도형 seed 선언", () => {
  test("도형 열일곱이 중복 없이 있고 대응이 열일곱 도형을 모두 덮는다", () => {
    expect(sidoShapeCodes).toHaveLength(17);
    expect(new Set(sidoShapeCodes).size).toBe(17);
    expect(new Set(eligibilitySidoShapeMappings.map((row) => row.shapeCode))).toEqual(new Set(sidoShapeCodes));
  });

  test("한 도형에 걸친 코드만 exact이고 여러 도형에 걸친 코드는 모두 overlaps다", () => {
    const shapesByCode = new Map<string, string[]>();
    for (const row of eligibilitySidoShapeMappings) {
      shapesByCode.set(row.eligibilityCode, [...(shapesByCode.get(row.eligibilityCode) ?? []), row.shapeCode]);
    }
    for (const row of eligibilitySidoShapeMappings) {
      const spans = shapesByCode.get(row.eligibilityCode)!.length;
      expect(row.relation).toBe(spans === 1 ? "exact" : "overlaps");
    }
    expect(shapesByCode.get("18000")).toEqual(["gwangju", "south-jeolla"]);
  });

  test("출발 코드는 eaT 시도 전체 코드이고 근거 라벨은 공백 없는 `축약/전체` 꼴이다", () => {
    for (const row of eligibilitySidoShapeMappings) {
      expect(row.eligibilityCode).toMatch(/^\d{2}000$/);
      expect(row.wholeAreaLabel).toMatch(/^\S+\/전체$/);
    }
    // 같은 코드에 다른 근거 라벨을 적으면 근거 판정이 둘로 갈린다.
    const labelByCode = new Map(eligibilitySidoShapeMappings.map((row) => [row.eligibilityCode, row.wholeAreaLabel]));
    for (const row of eligibilitySidoShapeMappings) expect(labelByCode.get(row.eligibilityCode)).toBe(row.wholeAreaLabel);
  });

  test("공고지역 시도 코드도 열일곱 도형을 모두 덮고, 두 도형에 걸친 전남광주만 overlaps다", () => {
    expect(new Set(auctionLocationSidoShapeMappings.map((row) => row.shapeCode))).toEqual(new Set(sidoShapeCodes));
    for (const row of auctionLocationSidoShapeMappings) {
      expect(row.sidoCode).toMatch(/^[1-9]\d?$/);
      expect(row.relation).toBe(row.sidoCode === "18" ? "overlaps" : "exact");
    }
  });

  test("시작 경계는 세종 출범일 한국 시각 자정이다", () => {
    expect(SIDO_SHAPE_VALID_FROM.toString()).toBe("2012-06-30T15:00:00Z");
  });
});

describe("시도 지도 도형 seed SQL", () => {
  test("도형 값은 체계를 이름으로 골라 덧쓰지 않고, 대응은 두 체계를 이름으로 고르고 근거 관측이 있을 때만 넣는다", async () => {
    const [values, mapping, ...rest] = await capture();

    expect(rest).toEqual([]);
    expect(values!.sql).toContain("insert into core.code_value");
    expect(values!.sql).toContain("on conflict (code_scheme_id, code) do nothing");
    expect(values!.params).toEqual([SIDO_SHAPE_VALID_FROM.toString(), [...sidoShapeCodes], SIDO_SHAPE_SCHEME]);

    expect(mapping!.sql).toContain("insert into core.code_mapping");
    expect(mapping!.sql).toContain("core.code_label_observation");
    expect(mapping!.sql).toContain("where not exists");
    expect(mapping!.params).toContainEqual(expect.arrayContaining([ELIGIBILITY_AREA_SCHEME, AUCTION_LOCATION_SIDO_SCHEME]));
    expect(mapping!.params).toContain(SIDO_SHAPE_SCHEME);
    expect(mapping!.params).toContain("reviewed");
  });
});
