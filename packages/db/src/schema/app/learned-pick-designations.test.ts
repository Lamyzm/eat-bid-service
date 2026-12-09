import { describe, expect, test } from "bun:test";
import { getTableConfig } from "drizzle-orm/pg-core";

import { businessNumberLink } from "./business-number-links";
import { learnedPickDesignation } from "./learned-pick-designations";

const designation = getTableConfig(learnedPickDesignation);
const link = getTableConfig(businessNumberLink);

function indexColumns(config: typeof designation, name: string) {
  const found = config.indexes.find((index) => index.config.name === name);
  return {
    unique: found?.config.unique,
    where: found?.config.where,
    columns: found?.config.columns.map((column) => ("name" in column ? column.name : String(column))),
  };
}

describe("학습 지정 schema", () => {
  test("계정·업체·정한 운영자·시각·까닭을 담고 닫는 것은 지우지 않고 닫은 시각을 채운다", () => {
    expect(designation.schema).toBe("app");
    expect(designation.name).toBe("learned_pick_designation");
    expect(designation.columns.map((column) => column.name)).toEqual([
      "learned_pick_designation_id",
      "workspace_id",
      "supplier_party_id",
      "designated_at",
      "designated_by_principal_id",
      "cause",
      "ended_at",
      "ended_by_principal_id",
      "ended_by_business_number_link_id",
    ]);
  });

  test("계정마다 지금 지정은 부분 unique로 하나다", () => {
    const current = indexColumns(designation, "learned_pick_designation_current_key");
    expect(current.unique).toBe(true);
    expect(current.columns).toEqual(["workspace_id"]);
    expect(current.where).toBeDefined();
  });

  test("업체 번호에는 FK를 걸지 않고 사업자번호를 복제하지 않는다", () => {
    expect(designation.columns.map((column) => column.name)).not.toContain("business_number");
    expect(designation.foreignKeys.map((foreignKey) => foreignKey.getName()).sort()).toEqual([
      "learned_pick_designation_designated_by_principal_fkey",
      "learned_pick_designation_ended_by_link_fkey",
      "learned_pick_designation_ended_by_principal_fkey",
      "learned_pick_designation_workspace_fkey",
    ]);
  });
});

describe("연결 계정 결정 schema", () => {
  test("사업자번호·연결 계정·정한 운영자·시각·취소를 담는다", () => {
    expect(link.schema).toBe("app");
    expect(link.name).toBe("business_number_link");
    expect(link.columns.map((column) => column.name)).toEqual([
      "business_number_link_id",
      "business_number",
      "workspace_id",
      "decided_at",
      "decided_by_principal_id",
      "cause",
      "cancelled_at",
      "cancelled_by_principal_id",
    ]);
    expect(link.checks.map((check) => check.name).sort()).toEqual([
      "business_number_link_cancelled_complete",
      "business_number_link_cancelled_order",
      "business_number_link_cause",
      "business_number_link_number_digits",
    ]);
  });

  test("번호마다 결정이 여러 줄 쌓이도록 번호에 unique를 걸지 않는다", () => {
    const byNumber = indexColumns(link as typeof designation, "business_number_link_number_idx");
    // 연결 바꾸기는 새 줄이고 취소는 가장 나중 줄만 무른다. 번호 unique를 걸면 이력이 남지 않는다.
    expect(byNumber.unique).toBe(false);
    expect(byNumber.columns).toEqual(["business_number", "business_number_link_id"]);
  });
});
