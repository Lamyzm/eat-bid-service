import { describe, expect, test } from "bun:test";
import { getTableConfig } from "drizzle-orm/pg-core";

import { learnedPickEnablement } from "./learned-pick-enablement";

const config = getTableConfig(learnedPickEnablement);
const columnNames = config.columns.map((column) => column.name);
const checkNames = config.checks.map((check) => check.name);

describe("학습 맞춤 스위치 schema", () => {
  test("한 줄은 워크스페이스·업체와 켠·끈 운영자·시각이고 행을 지우지 않는다", () => {
    expect(config.schema).toBe("app");
    expect(config.name).toBe("learned_pick_enablement");
    expect(columnNames).toEqual([
      "learned_pick_enablement_id",
      "workspace_id",
      "supplier_party_id",
      "enabled_at",
      "enabled_by_principal_id",
      "disabled_at",
      "disabled_by_principal_id",
    ]);
    // 켠 사실은 결측일 수 없고, 끈 사실은 아직 없을 수 있다 — 비어 있으면 켜진 줄이다.
    const notNull = Object.fromEntries(config.columns.map((column) => [column.name, column.notNull]));
    expect(notNull.enabled_at).toBe(true);
    expect(notNull.enabled_by_principal_id).toBe(true);
    expect(notNull.disabled_at).toBe(false);
    expect(notNull.disabled_by_principal_id).toBe(false);
  });

  test("워크스페이스마다 켜진 줄은 하나다", () => {
    const active = config.indexes.find((index) => index.config.name === "learned_pick_enablement_active_key");

    expect(active?.config.unique).toBe(true);
    expect(active?.config.columns.map((column) => ("name" in column ? column.name : String(column))))
      .toEqual(["workspace_id"]);
    // 끈 줄을 남기면서 켜진 줄만 하나로 묶는 길은 부분 unique뿐이다.
    expect(active?.config.where).toBeDefined();
  });

  test("업체는 숫자 id로 참조하고 사업자번호를 복제하지 않는다", () => {
    expect(columnNames).not.toContain("business_number");
    expect(columnNames).not.toContain("supplier_label");
    // 업체 번호에는 FK를 걸지 않는다(수집이 쓰는 core 표의 잠금). 워크스페이스·운영자만 FK다.
    expect(config.foreignKeys.map((foreignKey) => foreignKey.getName()).sort()).toEqual([
      "learned_pick_enablement_disabled_by_principal_fkey",
      "learned_pick_enablement_enabled_by_principal_fkey",
      "learned_pick_enablement_workspace_fkey",
    ]);
  });

  test("끈 기록은 반쪽으로 남지 않는다", () => {
    expect(checkNames).toContain("learned_pick_enablement_disabled_complete");
    expect(checkNames).toContain("learned_pick_enablement_disabled_order");
  });
});
