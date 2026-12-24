import { describe, expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { reservePriceDraw } from "./index";
import {
  checkNames,
  columnNames,
  columnNullability,
  columnSqlTypes,
  columns,
  expectNoDerivedVerdictColumns,
  foreignKeyColumnSets,
} from "./table-config.fixture";

describe("예비가격 추첨 후보(reserve_price_draw) 계약", () => {
  test("개정본 하나에 추첨은 한 줄뿐이다", () => {
    const keys = columns(reservePriceDraw).filter((column) => column.primary);

    expect(keys.map((column) => column.name)).toEqual(["auction_revision_id"]);
  });

  test("후보의 번호·배율·금액·뽑힘 표시를 같은 자리의 배열로 두고 모두 필수다", () => {
    expect(columnNames(reservePriceDraw)).toEqual([
      "auction_revision_id",
      "auction_attempt_id",
      "candidate_sequences",
      "candidate_ratios",
      "candidate_amounts",
      "currency",
      "selection_code_value_ids",
      "observation_id",
    ]);
    expect(Object.values(columnNullability(reservePriceDraw))).toEqual(Array(8).fill(true));
    // drizzle의 `getSQLType`은 배열 표시를 빼고 원소 타입만 준다. 배열이라는 사실은 migration.sql에서 본다.
    expect(columnSqlTypes(reservePriceDraw).candidate_ratios).toBe("numeric(7, 6)");
    expect(columnSqlTypes(reservePriceDraw).candidate_amounts).toBe("numeric(18, 2)");
  });

  test("배열 길이가 어긋나거나 빈 자리가 있는 추첨을 named check로 막는다", () => {
    expect(checkNames(reservePriceDraw)).toEqual([
      "reserve_price_draw_candidates_aligned",
      "reserve_price_draw_candidates_present",
    ]);
  });

  test("추첨은 개정본과 공고의 짝, 관측을 외래 키로 고정한다", () => {
    expect(foreignKeyColumnSets(reservePriceDraw)).toEqual(expect.arrayContaining([
      {
        columns: ["auction_revision_id", "auction_attempt_id"],
        foreignTable: "auction_revision",
      },
      { columns: ["observation_id"], foreignTable: "raw_observation" },
    ]));
  });

  test("우리가 다시 계산한 예정가격이나 하한 열을 두지 않는다", () => {
    expect(expectNoDerivedVerdictColumns(reservePriceDraw)).toEqual([]);
  });

  test("migration은 네 열을 PostgreSQL 배열로 만든다", async () => {
    const sql = await readFile(
      new URL("../../../drizzle/20261224002325_reserve_price_draw/migration.sql", import.meta.url),
      "utf8",
    );

    expect(sql).toContain('"candidate_sequences" text[] NOT NULL');
    expect(sql).toContain('"candidate_ratios" numeric(7,6)[] NOT NULL');
    expect(sql).toContain('"candidate_amounts" numeric(18,2)[] NOT NULL');
    expect(sql).toContain('"selection_code_value_ids" bigint[] NOT NULL');
  });
});
