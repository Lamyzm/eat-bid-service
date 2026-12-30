import { describe, expect, test } from "bun:test";
import { getTableConfig } from "drizzle-orm/pg-core";

import { accountBusinessSlotChange } from "./account-business-slots";

describe("계정 사업장 칸 수 기록 표 schema", () => {
  const config = getTableConfig(accountBusinessSlotChange);

  test("한 줄은 계정·칸 수·바꾼 사람·때이고 바꾸기 전 값은 앞 줄에서 읽는다", () => {
    expect(config.schema).toBe("app");
    expect(config.columns.map((column) => column.name)).toEqual([
      "account_business_slot_change_id",
      "workspace_id",
      "slots",
      "changed_by_principal_id",
      "changed_at",
    ]);
    expect(config.columns.every((column) => column.notNull)).toBe(true);
  });

  test("계정의 가장 나중 줄을 색인 하나로 읽고 칸 수의 범위를 제약으로 지킨다", () => {
    const index = config.indexes.find((entry) => entry.config.name === "account_business_slot_change_workspace_idx");
    expect(index?.config.columns.map((column) => ("name" in column ? column.name : null))).toEqual([
      "workspace_id",
      "account_business_slot_change_id",
    ]);
    expect(config.checks.map((check) => check.name)).toEqual(["account_business_slot_change_slots_range"]);
  });
});
