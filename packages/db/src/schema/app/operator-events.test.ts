import { describe, expect, test } from "bun:test";
import { getTableConfig } from "drizzle-orm/pg-core";

import { operatorEvent } from "./operator-events";

const config = getTableConfig(operatorEvent);
const columnNames = config.columns.map((column) => column.name);
const checkNames = config.checks.map((check) => check.name);

describe("운영 사건 표 schema", () => {
  test("한 줄은 계정·사건 종류·시각과 그때 굳힌 사실이다", () => {
    expect(config.schema).toBe("app");
    expect(config.name).toBe("operator_event");
    expect(columnNames).toEqual([
      "operator_event_id",
      "workspace_id",
      "kind",
      "occurred_at",
      "business_number_prefix",
      "eat_firm_name",
      "same_number_workspace_ids",
      "account_pass_ends_at",
      "active_business_count",
      "business_slots",
    ]);
  });

  test("텔레그램으로 나가는 표라 사용자가 넣은 글·이름·메일 열이 없다", () => {
    for (const forbidden of ["business_number", "address_text", "phone", "email", "name", "display_name", "memo", "payer_name"]) {
      expect(columnNames).not.toContain(forbidden);
    }
  });

  test("새 고객은 계정마다 한 번이다", () => {
    const once = config.indexes.find((index) => index.config.name === "operator_event_customer_registered_key");
    expect(once?.config.unique).toBe(true);
    expect(once?.config.where).toBeDefined();
  });

  test("사건 종류·번호 앞자리·이용권 끝·칸 초과 두 수의 자리를 제약으로 지킨다", () => {
    expect(checkNames.sort()).toEqual([
      "operator_event_business_number_prefix_digits",
      "operator_event_customer_registered_has_prefix",
      "operator_event_kind_known",
      "operator_event_pass_end_only_on_pass",
      "operator_event_slot_counts_only_on_exceeded",
      "operator_event_slots_exceeded_has_no_business",
    ]);
  });

  test("같은 번호 계정은 비어 있으면 빈 배열이지 모름이 아니다", () => {
    const column = config.columns.find((entry) => entry.name === "same_number_workspace_ids");
    expect(column?.notNull).toBe(true);
    expect(column?.hasDefault).toBe(true);
  });
});
