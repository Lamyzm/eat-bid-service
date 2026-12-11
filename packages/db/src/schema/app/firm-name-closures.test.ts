import { describe, expect, test } from "bun:test";
import { getTableConfig } from "drizzle-orm/pg-core";

import { firmNameClosure, firmNameClosureKinds } from "./firm-name-closures";

const config = getTableConfig(firmNameClosure);
const columnNames = config.columns.map((column) => column.name);

describe("업체 이름 닫힘 기록 표 schema", () => {
  test("한 줄은 업체·닫기 또는 되돌리기·확인 방법·사유·처리 운영자·시각이다", () => {
    expect(config.schema).toBe("app");
    expect(config.name).toBe("firm_name_closure");
    expect(columnNames).toEqual([
      "firm_name_closure_id",
      "supplier_party_id",
      "kind",
      "verification",
      "reason",
      "actor_principal_id",
      "occurred_at",
    ]);
    expect([...firmNameClosureKinds]).toEqual(["closed", "reopened"]);
  });

  test("등록증 사본에서 옮겨 적을 대표자·주소·사업자번호 열이 없다", () => {
    // 사본은 확인 뒤 지우고 확인 방법만 남긴다(firm-lookup.md §5.5). 열이 생기면 개인정보를 보관하게 된다.
    for (const forbidden of ["business_number", "representative", "owner_name", "address", "birth", "phone", "attachment"]) {
      expect(columnNames.some((name) => name.includes(forbidden))).toBe(false);
    }
  });

  test("core 업체 표에는 FK를 걸지 않고 처리 운영자만 가리킨다", () => {
    // core FK 마이그레이션은 수집 쓰기와 잠금을 다툰다(operator_recent_firm과 같은 판단).
    expect(config.foreignKeys.map((key) => key.getName())).toEqual(["firm_name_closure_actor_fkey"]);
  });

  test("닫기에만 본인 확인이 붙고 사유는 비울 수 없다", () => {
    const checks = config.checks.map((check) => check.name);
    expect(checks).toContain("firm_name_closure_kind_known");
    expect(checks).toContain("firm_name_closure_verification_matches_kind");
    expect(checks).toContain("firm_name_closure_reason_present");
  });
});
