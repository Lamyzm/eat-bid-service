import { describe, expect, test } from "bun:test";
import { getTableConfig } from "drizzle-orm/pg-core";

import { accountSeat } from "./account-seats";

describe("계정 자리 표 schema", () => {
  const config = getTableConfig(accountSeat);

  test("한 줄은 계정, 지역, 품목과 넣은 일, 뺀 일이고 기간과 상태는 없다", () => {
    expect(config.schema).toBe("app");
    expect(config.columns.map((column) => column.name)).toEqual([
      "account_seat_id",
      "workspace_id",
      "region_code_value_id",
      "item_code_value_id",
      "added_at",
      "added_by_principal_id",
      "removed_at",
      "removed_by_principal_id",
    ]);
    // 빼기 전에는 뺀 일 두 열만 비어 있다.
    expect(config.columns.filter((column) => !column.notNull).map((column) => column.name))
      .toEqual(["removed_at", "removed_by_principal_id"]);
  });

  test("막는 것은 같은 계정이 같은 자리에 두 번 드는 일뿐이다", () => {
    const unique = config.indexes.filter((entry) => entry.config.unique);
    expect(unique.map((entry) => entry.config.name)).toEqual(["account_seat_current_key"]);
    expect(unique[0]?.config.columns.map((column) => ("name" in column ? column.name : null)))
      .toEqual(["region_code_value_id", "item_code_value_id", "workspace_id"]);
    expect(unique[0]?.config.where).toBeDefined();
    expect(config.checks.map((check) => check.name)).toEqual(["account_seat_removal_whole"]);
  });
});
