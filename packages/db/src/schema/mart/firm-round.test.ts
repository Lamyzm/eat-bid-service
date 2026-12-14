import { describe, expect, test } from "bun:test";
import { getTableConfig } from "drizzle-orm/pg-core";

import { firmRoundEntry, firmRoundEntryResults } from "./firm-round";
import {
  checkNames,
  columnNullability,
  foreignKeyColumnSets,
  forbiddenMartColumns,
  indexColumnNames,
  indexNames,
  migrationSql,
} from "./table-config.fixture";

const migration = "20261213234955_firm_round_entry";

describe("업체 회차 mart 표 스키마", () => {
  test("한 줄은 build 안의 (업체, 공고)이고 업체 하나의 기간 범위를 PK 색인으로 읽는다", () => {
    const config = getTableConfig(firmRoundEntry);

    expect(config.schema).toBe("mart");
    expect(config.primaryKeys.map((key) => key.columns.map((column) => column.name))).toEqual([
      ["build_id", "supplier_party_id", "opened_at", "auction_attempt_id"],
    ]);
    // 색인은 기관 쪽 하나만 더한다 — 사본 크기 문(ADR 0099)을 지나려고 업체 쪽 색인을 PK와 겹쳐 두지 않는다.
    expect(indexNames(firmRoundEntry)).toEqual(["firm_round_entry_build_organization_opened_idx"]);
    expect(indexColumnNames(firmRoundEntry, "firm_round_entry_build_organization_opened_idx")).toEqual([
      "build_id",
      "organization_id",
      "opened_at",
    ]);
  });

  test("core FK 없이 build 원장만 가리키고 승패 어간 열을 두지 않는다", () => {
    // core FK는 만들 때 core 표를 잠가 백필 투영과 부딪친다(EAT-340).
    expect(foreignKeyColumnSets(firmRoundEntry)).toEqual([{ columns: ["build_id"], foreignTable: "build" }]);
    expect(forbiddenMartColumns(firmRoundEntry)).toEqual([]);
  });

  test("결과 갈래는 다섯 값이고 낙찰 업체 열과 서로 맞물리게 CHECK로 못 박는다", () => {
    expect([...firmRoundEntryResults]).toEqual(["awarded", "above-floor", "below-floor", "not-awarded", "unknown"]);
    expect(checkNames(firmRoundEntry)).toEqual(expect.arrayContaining([
      "firm_round_entry_result_allowed",
      "firm_round_entry_counts_positive",
      "firm_round_entry_result_matches_winner",
    ]));
    const notNull = columnNullability(firmRoundEntry);
    expect(notNull.result).toBe(true);
    expect(notNull.supplier_label).toBe(false);
    expect(notNull.bid_base_rate).toBe(false);
  });

  test("building build에만 쓰게 하는 trigger를 붙이고 build 원장이 새 mart 이름을 받는다", () => {
    const sql = migrationSql(migration);

    expect(sql).toContain('CREATE TRIGGER "firm_round_entry_build_is_building"');
    expect(sql).toContain('ON "mart"."firm_round_entry"');
    expect(sql).toContain("'firm_round_entry'");
    // 이 마이그레이션은 이 표 하나만 더한다. core 표를 건드리면 백필 투영과 잠금이 부딪친다(EAT-340).
    expect(sql).not.toContain('"core".');
  });
});
