import { describe, expect, test } from "bun:test";
import { getTableConfig } from "drizzle-orm/pg-core";

import { valueCheckTarget } from "./value-check-targets";

describe("확인 대상 표 스키마", () => {
  test("같은 업체는 확인 중인 줄이 하나이고 뺀 줄은 지우지 않고 뺀 사람·시각을 함께 남긴다", () => {
    const config = getTableConfig(valueCheckTarget);

    expect(config.schema).toBe("app");
    const active = config.indexes.find((index) => index.config.name === "value_check_target_active_party_key");
    expect(active?.config.unique).toBe(true);
    expect(active?.config.where).toBeDefined();
    expect(config.checks.map((check) => check.name)).toEqual(expect.arrayContaining([
      "value_check_target_removed_complete",
      "value_check_target_removed_order",
      "value_check_target_reason_present",
      "value_check_target_business_number_digits",
    ]));
    // core 업체 번호에는 FK를 걸지 않는다 — 운영자 FK 둘뿐이다.
    expect(config.foreignKeys.map((key) => key.getName()).sort()).toEqual([
      "value_check_target_added_by_principal_fkey",
      "value_check_target_removed_by_principal_fkey",
    ]);
  });
});
