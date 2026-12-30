import { describe, expect, test } from "bun:test";
import { getTableConfig } from "drizzle-orm/pg-core";

import { learnedPickModel } from "./learned-pick-model";
import { learnedPickTickets, learnedPickValue } from "./learned-pick-value";
import { learnedPickValueFirm } from "./learned-pick-value-firm";
import {
  checkNames,
  columnNames,
  columnSqlTypes,
  forbiddenMartColumns,
  foreignKeyColumnSets,
  indexNames,
  migrationSql,
} from "./table-config.fixture";

const learnedPickMigration = "20261206034145_learned_pick_tables";

describe("학습 맞춤 모형 표 스키마", () => {
  test("가중치 바이트는 형식·sha256·학습 주체와 함께만 앉는다", () => {
    const config = getTableConfig(learnedPickModel);

    expect(config.schema).toBe("mart");
    expect(config.name).toBe("learned_pick_model");
    // build 하나가 모형 한 벌이라 계보 열이 곧 PK다.
    expect(config.columns.filter((column) => column.primary).map((column) => column.name)).toEqual(["build_id"]);
    expect(columnSqlTypes(learnedPickModel).weights).toBe("bytea");
    for (const name of ["weights_format", "model_sha256", "trained_by"]) {
      expect(columnNames(learnedPickModel)).toContain(name);
      expect(config.columns.find((column) => column.name === name)?.notNull).toBe(true);
    }
    expect(checkNames(learnedPickModel)).toContain("learned_pick_model_weights_not_empty");
    expect(checkNames(learnedPickModel)).toContain("learned_pick_model_sha256_hex");
    expect(checkNames(learnedPickModel)).toContain("learned_pick_model_trainer_allowed");
    expect(checkNames(learnedPickModel)).toContain("learned_pick_model_weights_format_allowed");
  });

  test("연구 PC 동결본은 출처 열 둘을 함께 달고 운영 학습은 torch 판을 안다", () => {
    const checks = checkNames(learnedPickModel);

    expect(columnNames(learnedPickModel)).toContain("research_freeze_sha256");
    expect(columnNames(learnedPickModel)).toContain("research_code_hash");
    expect(checks).toContain("learned_pick_model_research_origin_complete");
    expect(checks).toContain("learned_pick_model_operational_knows_torch");
    // 두 출처 열은 비어 있을 수 있다. 운영 학습이면 적을 것이 없다.
    const research = getTableConfig(learnedPickModel).columns
      .filter((column) => column.name.startsWith("research_"));
    expect(research.map((column) => column.notNull)).toEqual([false, false]);
  });

  test("달 열은 1일이고 학습 → 검증 → 개찰 순서를 지킨다", () => {
    const types = columnSqlTypes(learnedPickModel);

    for (const name of ["award_month_kst", "train_from_month_kst", "train_to_month_kst", "validation_month_kst"]) {
      expect(types[name]).toBe("date");
    }
    expect(checkNames(learnedPickModel)).toContain("learned_pick_model_months_are_first_day");
    expect(checkNames(learnedPickModel)).toContain("learned_pick_model_month_order");
    // 지난 달 모형도 남으므로 달로 찾는 길이 있어야 한다.
    expect(indexNames(learnedPickModel)).toContain("learned_pick_model_award_month_idx");
  });

  test("계보와 입력 시점은 build가 갖고 모형 표가 복제하지 않는다", () => {
    const names = columnNames(learnedPickModel);

    expect(foreignKeyColumnSets(learnedPickModel)).toEqual([
      { columns: ["build_id"], foreignTable: "build" },
    ]);
    for (const duplicated of ["publication_id", "source_release_id", "calc_version", "builder_version", "as_of"]) {
      expect(names).not.toContain(duplicated);
    }
  });
});

describe("학습 맞춤 값 표 스키마", () => {
  test("한 줄은 (build, 업체, 공고)이고 금액이 아니라 배수를 담는다", () => {
    const config = getTableConfig(learnedPickValue);

    expect(config.schema).toBe("mart");
    expect(config.name).toBe("learned_pick_value");
    expect(config.primaryKeys[0]?.columns.map((column) => column.name)).toEqual([
      "build_id",
      "supplier_party_id",
      "auction_attempt_id",
    ]);
    expect(columnNames(learnedPickValue)).toEqual([
      "build_id",
      "supplier_party_id",
      "auction_attempt_id",
      "auction_revision_id",
      "multiple_ten_thousandths",
      "expected_position_wins",
      "memory_round_count",
      "model_build_id",
      "ticket_multiples",
      "computed_in_build_id",
    ]);
    // 금액은 서버가 배수와 그때의 기초금액·하한율로 만든다. 저장하면 같은 공고에 금액 진실이 둘이 된다.
    for (const name of columnNames(learnedPickValue)) {
      expect(name).not.toContain("amount");
    }
    expect(columnSqlTypes(learnedPickValue).multiple_ten_thousandths).toBe("integer");
    expect(forbiddenMartColumns(learnedPickValue)).toEqual([]);
  });

  test("격자 밖 배수와 기억 하한 미만은 값이 되지 못한다", () => {
    const checks = checkNames(learnedPickValue);

    expect(checks).toContain("learned_pick_value_multiple_in_grid");
    expect(checks).toContain("learned_pick_value_memory_at_least_minimum");
    expect(checks).toContain("learned_pick_value_expected_wins_nonnegative");
  });

  test("값 목록과 계산한 build는 비울 수 있고, 목록이 있으면 스무 칸이며 첫 칸이 고른 배수이고 계산한 build도 있다", () => {
    const added = getTableConfig(learnedPickValue).columns.filter((column) =>
      ["ticket_multiples", "computed_in_build_id"].includes(column.name),
    );

    // 두 열을 모르는 앞 버전 값 작업으로 롤백해도 줄을 쓸 수 있어야 한다.
    expect(added.map((column) => column.notNull)).toEqual([false, false]);
    expect(checkNames(learnedPickValue)).toContain("learned_pick_value_tickets_shape");
    const sql = migrationSql("20261230103542_learned_pick_ticket_multiples");
    expect(sql).toContain(`ADD COLUMN "ticket_multiples" smallint[]`);
    expect(sql).toContain(`cardinality("ticket_multiples") = ${learnedPickTickets.count}`);
    expect(sql).toContain(`"ticket_multiples"[1] = "multiple_ten_thousandths"`);
    expect(sql).toContain(`${learnedPickTickets.fromTenThousandths} <= all ("ticket_multiples")`);
    expect(sql).toContain(`${learnedPickTickets.toTenThousandths} >= all ("ticket_multiples")`);
    expect(sql).toContain(`ADD COLUMN "computed_in_build_id" bigint`);
    expect(sql).toContain(`"computed_in_build_id" is not null`);
    // 잠금을 쥔 채 값 표를 훑지 않게 한다.
    expect(sql).toContain("NOT VALID");
  });

  test("공고 번호에는 FK를 걸지 않고 build 둘만 가리킨다", () => {
    // 공고 표의 FK는 마이그레이션에서 수집 쓰기와 다투는 잠금을 잡는다(화면 장부와 같은 판단).
    expect(foreignKeyColumnSets(learnedPickValue)).toEqual([
      { columns: ["build_id"], foreignTable: "build" },
      { columns: ["model_build_id"], foreignTable: "build" },
    ]);
  });

  test("두 표 모두 building build에만 쓰게 하는 trigger를 붙인다", () => {
    const sql = migrationSql(learnedPickMigration);

    for (const table of ["learned_pick_model", "learned_pick_value"]) {
      expect(sql).toContain(`CREATE TRIGGER "${table}_build_is_building"`);
      expect(sql).toContain(`ON "mart"."${table}"`);
    }
    // 두 mart 이름이 build 원장의 허용 목록에 들어가야 build를 열 수 있다.
    expect(sql).toContain("'learned_pick_model', 'learned_pick_value'");
  });
});

describe("학습 맞춤 값 build의 업체 결과 표 스키마", () => {
  test("한 줄은 (build, 업체)이고 결과는 계산함·기억 모자람 둘뿐이다", () => {
    const config = getTableConfig(learnedPickValueFirm);

    expect(config.schema).toBe("mart");
    expect(config.name).toBe("learned_pick_value_firm");
    expect(columnNames(learnedPickValueFirm)).toEqual(["build_id", "supplier_party_id", "outcome"]);
    // 한 업체가 한 build에서 두 결과를 갖지 못하게 PK가 지킨다.
    expect(config.primaryKeys.map((key) => key.columns.map((column) => column.name))).toEqual([
      ["build_id", "supplier_party_id"],
    ]);
    expect(checkNames(learnedPickValueFirm)).toContain("learned_pick_value_firm_outcome_known");
    expect(foreignKeyColumnSets(learnedPickValueFirm)).toEqual([{ columns: ["build_id"], foreignTable: "build" }]);
    expect(forbiddenMartColumns(learnedPickValueFirm)).toEqual([]);
  });

  test("값 줄과 같이 building build에만 쓰게 하는 trigger를 붙인다", () => {
    const sql = migrationSql("20261209163642_learned_pick_value_target");

    expect(sql).toContain(`CREATE TRIGGER "learned_pick_value_firm_build_is_building"`);
    expect(sql).toContain(`ON "mart"."learned_pick_value_firm"`);
  });
});
