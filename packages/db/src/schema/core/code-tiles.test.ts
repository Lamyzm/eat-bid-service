import { describe, expect, test } from "bun:test";
import { PgDialect, getTableConfig } from "drizzle-orm/pg-core";

import { codeValueTile } from "./code-tiles";
import { columnNullability, columnSqlTypes, foreignKeyColumnSets, uniqueColumnSets } from "./table-config.fixture";

const checkExpression = (name: string) => {
  const constraint = getTableConfig(codeValueTile).checks.find((candidate) => candidate.name === name);
  if (constraint === undefined) throw new Error(`check constraint is missing: ${name}`);
  return new PgDialect().sqlToQuery(constraint.value).sql;
};

describe("코드 값 칸 배치 DDL", () => {
  test("행·열은 smallint이고 네 열 모두 비울 수 없다", () => {
    expect(columnSqlTypes(codeValueTile)).toEqual({
      layout: "varchar(64)", code_value_id: "bigint", tile_row: "smallint", tile_column: "smallint",
    });
    expect(columnNullability(codeValueTile)).toMatchObject({ tile_row: true, tile_column: true });
  });

  test("한 배치 안에서 한 코드는 칸 하나이고 한 칸에는 코드 하나다", () => {
    const primaryKeys = getTableConfig(codeValueTile).primaryKeys.map((key) => key.columns.map((column) => column.name));
    expect(primaryKeys).toEqual([["layout", "code_value_id"]]);
    expect(uniqueColumnSets(codeValueTile)).toEqual([["layout", "tile_row", "tile_column"]]);
  });

  test("칸은 code_value를 가리키고 행·열은 공개 계약 범위(0~15) 안이다", () => {
    expect(foreignKeyColumnSets(codeValueTile)).toEqual([{ columns: ["code_value_id"], foreignTable: "code_value" }]);
    expect(checkExpression("code_value_tile_position_range")).toContain("between 0 and 15");
  });

  test("배치 이름은 전국 시도 칸과 시도 전체 코드마다 시군구 칸 꼴만 받는다", () => {
    const pattern = /'\^eligibility-\(sido\|sigungu:\[0-9\]\{2\}000\)\$'/;
    expect(checkExpression("code_value_tile_layout_shape")).toMatch(pattern);
    const allowed = new RegExp("^eligibility-(sido|sigungu:[0-9]{2}000)$");
    expect(["eligibility-sido", "eligibility-sigungu:15000"].every((name) => allowed.test(name))).toBe(true);
    expect(["eligibility-sigungu:15653", "auction-location-sido", "eligibility-sigungu:경남"].some((name) => allowed.test(name))).toBe(false);
  });
});
