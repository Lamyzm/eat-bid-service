import { describe, expect, test } from "bun:test";
import { getViewConfig } from "drizzle-orm/pg-core";

import { migrationSql } from "../mart/table-config.fixture";
import { learnedPickValueTarget } from "./learned-pick-value-targets";

const config = getViewConfig(learnedPickValueTarget);

describe("값 계산 대상 view schema", () => {
  test("app의 view이고 이용권 계정의 등록 사업장마다 한 줄을 낸다", () => {
    expect(config.schema).toBe("app");
    expect(config.name).toBe("learned_pick_value_target");
    expect(Object.keys(config.selectedFields)).toEqual(["workspaceId", "registeredBusinessId", "supplierPartyId", "source", "targetSince"]);
  });

  test("감시용 열을 더하는 마이그레이션은 view를 지우지 않고 바꿔 dataplane grant를 지킨다(#628)", () => {
    const migration = migrationSql("20261210174246_learned_pick_value_target_since");
    expect(migration).not.toContain(`DROP VIEW "app"."learned_pick_value_target"`);
    expect(migration).toContain(`CREATE OR REPLACE VIEW "app"."learned_pick_value_target"`);
    expect(migration).toContain("as target_since");
    expect(migration).not.toContain("learned_pick_enablement");
  });

  test("이용권·등록·학습 지정을 묶고 연결 계정 결정은 묶지 않는다", () => {
    const migration = migrationSql("20261209163642_learned_pick_value_target");
    const start = migration.indexOf(`CREATE VIEW "app"."learned_pick_value_target"`);
    expect(start).toBeGreaterThanOrEqual(0);
    const definition = migration.slice(start);
    for (const table of ["app.account_pass", "app.registered_business", "app.learned_pick_designation", "core.supplier_party"]) {
      expect(definition).toContain(table);
    }
    // 같은 번호를 여러 계정에서 막지 않는다(ADR 0089 결정 3, #473).
    expect(definition).not.toContain("business_number_link");
    // 옛 스위치는 계산 대상이 아니다.
    expect(definition).not.toContain("learned_pick_enablement");
  });

  test("등록 사업장 전부를 대상으로 바꾸는 마이그레이션은 지정을 읽지 않고 view를 지우지 않는다(#827)", () => {
    const migration = migrationSql("20261211074546_every_registered_business_value_target");
    expect(migration).not.toContain(`DROP VIEW "app"."learned_pick_value_target"`);
    expect(migration).toContain(`CREATE OR REPLACE VIEW "app"."learned_pick_value_target"`);
    const definition = migration.slice(migration.indexOf("CREATE OR REPLACE VIEW"));
    // 계정마다 한 줄로 줄이던 distinct on과 지정 표가 없어야 등록 사업장이 모두 대상이 된다.
    expect(definition).not.toContain("learned_pick_designation");
    expect(definition).not.toContain("distinct on (business.workspace_id)");
    for (const table of ["app.account_pass", "app.registered_business", "core.supplier_party"]) {
      expect(definition).toContain(table);
    }
    expect(definition).not.toContain("business_number_link");
    expect(definition).toContain("as target_since");
  });
});
