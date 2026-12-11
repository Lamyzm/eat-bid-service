import { describe, expect, test } from "bun:test";
import { getTableConfig } from "drizzle-orm/pg-core";
import { firmDirectory, firmRoundEntry, firmRoundItem, firmRoundOutcomes } from "./firm-round";
import {
  checkNames,
  columnNullability,
  columnSqlTypes,
  forbiddenMartColumns,
  foreignKeyColumnSets,
  indexNames,
  migrationSql,
} from "./table-config.fixture";

const firmMigration = "20261211082015_firm_round_marts";

const primaryKeyColumns = (table: Parameters<typeof getTableConfig>[0]) =>
  getTableConfig(table).primaryKeys.map((key) => key.columns.map((column) => column.name));

describe("업체 이력 mart 스키마", () => {
  test("한 줄은 (build, 업체, 공고)이고 업체 상세는 기본키 앞머리로 읽는다", () => {
    const config = getTableConfig(firmRoundEntry);

    expect(config.schema).toBe("mart");
    expect(config.name).toBe("firm_round_entry");
    expect(primaryKeyColumns(firmRoundEntry)).toEqual([["build_id", "supplier_party_id", "auction_attempt_id"]]);
    // 공고 상세의 "이 기관 지난 낙찰"만 따로 색인을 탄다. 업체 쪽 색인을 더하면 사본마다 약 0.6GB가 는다.
    expect(indexNames(firmRoundEntry)).toEqual(["firm_round_entry_build_org_opened_idx"]);
    expect(forbiddenMartColumns(firmRoundEntry)).toEqual([]);
  });

  test("값은 기초금액 대비 % 열 하나로 두고 결과는 다섯 말 밖을 받지 않는다", () => {
    const types = columnSqlTypes(firmRoundEntry);

    expect(types.base_relative_rate).toBe("numeric(9, 4)");
    expect(types.floor_line_base_relative).toBe("numeric(9, 4)");
    expect(types.awarded_base_relative_rate).toBe("numeric(9, 4)");
    expect([...firmRoundOutcomes]).toEqual(["awarded", "above_floor", "below_floor", "failed", "unknown"]);
    expect(columnNullability(firmRoundEntry).outcome).toBe(true);
    const checks = checkNames(firmRoundEntry);
    expect(checks).toContain("firm_round_entry_outcome_allowed");
    // 낙찰 줄의 낙찰자는 그 업체 자신이고 유찰 줄에는 낙찰자가 없다. 어긋나면 판정 조각이 갈라진 것이다.
    expect(checks).toContain("firm_round_entry_awarded_is_winner");
    expect(checks).toContain("firm_round_entry_failed_has_no_winner");
  });

  test("core 표에는 FK를 걸지 않고 build만 가리킨다", () => {
    // core FK는 마이그레이션이 수집 쓰기와 다투는 잠금을 잡는다(학습 맞춤 값과 같은 판단).
    expect(foreignKeyColumnSets(firmRoundEntry)).toEqual([{ columns: ["build_id"], foreignTable: "build" }]);
    expect(foreignKeyColumnSets(firmRoundItem)).toEqual([{ columns: ["build_id"], foreignTable: "build" }]);
    expect(primaryKeyColumns(firmRoundItem)).toEqual([["build_id", "auction_attempt_id", "item_code_value_id"]]);
  });
});

describe("업체 목록 mart 스키마", () => {
  test("한 줄은 (build, 업체)이고 창 안 숫자를 센 이력 build를 남긴다", () => {
    expect(primaryKeyColumns(firmDirectory)).toEqual([["build_id", "supplier_party_id"]]);
    expect(foreignKeyColumnSets(firmDirectory)).toEqual([
      { columns: ["build_id"], foreignTable: "build" },
      { columns: ["entry_build_id"], foreignTable: "build" },
    ]);
    // 사업자번호·대표자·연락처는 싣지 않는다(PDR-0020 결정 2).
    for (const name of getTableConfig(firmDirectory).columns.map((column) => column.name)) {
      expect(name).not.toContain("business_number");
      expect(name).not.toContain("phone");
    }
    expect(forbiddenMartColumns(firmDirectory)).toEqual([]);
    expect(checkNames(firmDirectory)).toContain("firm_directory_recent_counts_nonnegative");
  });
});

describe("업체 조회 mart 마이그레이션", () => {
  test("세 표 모두 building build에만 쓰게 하는 trigger를 붙이고 두 이름을 원장에 더한다", () => {
    const sql = migrationSql(firmMigration);

    for (const table of ["firm_round_entry", "firm_round_item", "firm_directory"]) {
      expect(sql).toContain(`CREATE TRIGGER "${table}_build_is_building"`);
      expect(sql).toContain(`ON "mart"."${table}"`);
    }
    expect(sql).toContain("'firm_round_entry', 'firm_directory'");
  });
});
