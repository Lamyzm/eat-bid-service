import { describe, expect, test } from "bun:test";
import { getTableConfig } from "drizzle-orm/pg-core";

import { martNames } from "./build";
import { firmValueComparison, firmValueComparisonBuild } from "./firm-value-comparison";
import { checkNames, columnNullability, foreignKeyColumnSets, forbiddenMartColumns, indexNames } from "./table-config.fixture";

describe("업체 값 비교 mart 표 스키마", () => {
  test("한 줄은 발행 안의 업체 하나와 개찰 달 하나이고 색인은 PK뿐이다", () => {
    const config = getTableConfig(firmValueComparison);

    expect(config.schema).toBe("mart");
    expect(config.primaryKeys.map((key) => key.columns.map((column) => column.name)))
      .toEqual([["comparison_build_id", "supplier_party_id", "opened_month_kst"]]);
    expect(indexNames(firmValueComparison)).toEqual([]);
  });

  test("발행 표만 참조하고 밤 build 이름에는 들지 않는다", () => {
    expect(foreignKeyColumnSets(firmValueComparison))
      .toEqual([{ columns: ["comparison_build_id"], foreignTable: "firm_value_comparison_build" }]);
    expect(forbiddenMartColumns(firmValueComparison)).toEqual([]);
    expect(martNames as readonly string[]).not.toContain("firm_value_comparison");
  });

  test("모든 열이 빈 값을 받지 않고 수의 범위를 DB가 지킨다", () => {
    for (const table of [firmValueComparisonBuild, firmValueComparison]) {
      expect(Object.values(columnNullability(table)).every(Boolean)).toBe(true);
    }
    expect(checkNames(firmValueComparison)).toEqual(expect.arrayContaining([
      "firm_value_comparison_month_first_day",
      "firm_value_comparison_counts_within_compared",
    ]));
  });
});
