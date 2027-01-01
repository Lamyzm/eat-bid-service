import { describe, expect, test } from "bun:test";
import { getTableConfig } from "drizzle-orm/pg-core";

import { firmPeriodSummary } from "./firm-period";
import { martNames } from "./build";
import {
  checkNames,
  columnNullability,
  foreignKeyColumnSets,
  forbiddenMartColumns,
  indexNames,
  migrationSql,
} from "./table-config.fixture";

describe("업체 12달 합계 mart 표 스키마", () => {
  test("한 줄은 build 안의 업체 하나이고 색인은 PK뿐이다", () => {
    const config = getTableConfig(firmPeriodSummary);

    expect(config.schema).toBe("mart");
    expect(config.primaryKeys.map((key) => key.columns.map((column) => column.name))).toEqual([["build_id", "supplier_party_id"]]);
    expect(indexNames(firmPeriodSummary)).toEqual([]);
  });

  test("core FK 없이 build 원장만 가리키고 새 mart 이름을 만들지 않는다", () => {
    expect(foreignKeyColumnSets(firmPeriodSummary)).toEqual([{ columns: ["build_id"], foreignTable: "build" }]);
    expect(forbiddenMartColumns(firmPeriodSummary)).toEqual([]);
    // 업체 회차 build가 같은 거래에서 함께 채운다. 이름을 따로 두면 두 표의 build 시각이 어긋나 같은 업체의 수가 갈린다(ADR 0157 결정 1).
    expect(martNames as readonly string[]).not.toContain("firm_period_summary");
  });

  test("정하지 않은 기준과 모르는 금액은 0이 아니라 null로 남길 수 있다", () => {
    const notNull = columnNullability(firmPeriodSummary);
    expect([notNull.high_bid_count, notNull.high_bid_floor_multiplier, notNull.awarded_amount, notNull.main_area_code_value_id])
      .toEqual([false, false, false, false]);
    expect([notNull.recommendable_bid_count, notNull.unknown_floor_bid_count]).toEqual([false, false]);
    expect([notNull.bid_count, notNull.average_award_count, notNull.seat_area_code_value_ids]).toEqual([true, true, true]);
    expect(checkNames(firmPeriodSummary)).toEqual(expect.arrayContaining([
      "firm_period_summary_counts_consistent",
      "firm_period_summary_currency_with_amount",
      "firm_period_summary_high_bids_whole",
      "firm_period_summary_recommendable_whole",
      "firm_period_summary_main_area_whole",
      "firm_period_summary_items_whole",
    ]));
  });

  test("추천이 나오는 공고 수의 확인은 이미 있는 줄을 훑지 않고 더한다", () => {
    const sql = migrationSql("20270101222609_firm_recommendable_bids");

    expect(sql).toContain('ADD CONSTRAINT "firm_period_summary_recommendable_whole"');
    // 생성된 문장에 손으로 더한 것이라 다시 만들면 사라진다. 빼면 잠금을 쥔 채 지난 build의 업체 줄 전체를 확인한다.
    expect(sql.trimEnd()).toEndWith("NOT VALID;");
  });

  test("building build에만 쓰게 하는 trigger를 붙이고 core 표는 건드리지 않는다", () => {
    const sql = migrationSql("20270101091612_firm_period_summary");

    expect(sql).toContain('CREATE TRIGGER "firm_period_summary_build_is_building"');
    expect(sql).toContain('ON "mart"."firm_period_summary"');
    expect(sql).not.toContain('"core".');
  });
});
