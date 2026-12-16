import { describe, expect, test } from "bun:test";
import { getTableConfig } from "drizzle-orm/pg-core";

import { valueModelScore, valueModelScoreTarget } from "./value-model-score";
import {
  checkNames,
  columnNullability,
  foreignKeyColumnSets,
  forbiddenMartColumns,
  indexNames,
  migrationSql,
} from "./table-config.fixture";

const migration = "20261209194005_value_check_replay";
const firmKeyMigration = "20261216130202_value_model_score_firm_key";

describe("업체 재생 성적 표 스키마", () => {
  test("한 줄은 (build, 업체, 개찰 달, 모델, 출처)이고 모델 숫자는 값을 냈을 때만 함께 있다", () => {
    const config = getTableConfig(valueModelScore);

    expect(config.schema).toBe("mart");
    expect(config.primaryKeys.map((key) => key.columns.map((column) => column.name))).toEqual([
      ["build_id", "supplier_party_id", "award_month_kst", "model_id", "source"],
    ]);
    const nullable = columnNullability(valueModelScore);
    // 업체 실제 값의 숫자는 모델 값이 없던 달에도 있어야 한다.
    for (const name of ["actual_expected_wins", "actual_replay_wins", "actual_expected_amount", "actual_replay_amount"]) {
      expect(nullable[name]).toBe(true);
    }
    for (const name of ["expected_wins", "replay_wins", "expected_amount", "replay_amount", "model_version"]) {
      expect(nullable[name]).toBe(false);
    }
    expect(checkNames(valueModelScore)).toEqual(expect.arrayContaining([
      "value_model_score_model_known",
      "value_model_score_source_known",
      "value_model_score_outcome_known",
      "value_model_score_model_numbers_follow_outcome",
      "value_model_score_intervals_ordered",
    ]));
    expect(foreignKeyColumnSets(valueModelScore)).toEqual([{ columns: ["build_id"], foreignTable: "build" }]);
    expect(forbiddenMartColumns(valueModelScore)).toEqual([]);
  });

  test("옮겨 온 줄도 그 줄을 계산한 build의 계보를 든다", () => {
    const nullable = columnNullability(valueModelScore);

    for (const name of ["computed_in_build_id", "source_release_id", "calc_version", "computed_at"]) {
      expect(nullable[name]).toBe(true);
    }
  });

  test("업체 계산 기록은 걸린 시간을 남기고 업체마다 마지막 build를 찾는 길이 있다", () => {
    const config = getTableConfig(valueModelScoreTarget);

    expect(config.primaryKeys.map((key) => key.columns.map((column) => column.name))).toEqual([
      ["build_id", "supplier_party_id"],
    ]);
    expect(columnNullability(valueModelScoreTarget).compute_seconds).toBe(true);
    expect(indexNames(valueModelScoreTarget)).toContain("value_model_score_target_party_build_idx");
    expect(forbiddenMartColumns(valueModelScoreTarget)).toEqual([]);
  });

  test("두 표 모두 building build에만 쓰게 하는 trigger를 붙이고 build 원장이 새 mart 이름을 받는다", () => {
    const sql = migrationSql(migration);

    for (const table of ["value_model_score", "value_model_score_target"]) {
      expect(sql).toContain(`CREATE TRIGGER "${table}_build_is_building"`);
      expect(sql).toContain(`ON "mart"."${table}"`);
    }
    expect(sql).toContain("'learned_pick_value', 'value_model_score'");
  });

  test("V6 성적 줄을 받고 키를 업체로 바꾸는 마이그레이션은 옛 확인 대상 열을 걷는다", () => {
    const sql = migrationSql(firmKeyMigration);

    expect(sql).toContain("'b0', 'k2', 'v6'");
    expect(sql).toContain(`DROP COLUMN "value_check_target_id"`);
  });
});
