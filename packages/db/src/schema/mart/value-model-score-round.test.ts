import { describe, expect, test } from "bun:test";
import { getTableConfig } from "drizzle-orm/pg-core";

import { learnedPickTickets } from "./learned-pick-value";
import { valueModelScoreRound } from "./value-model-score-round";
import { checkNames, columnNullability, foreignKeyColumnSets, forbiddenMartColumns, migrationSql } from "./table-config.fixture";

const migration = "20261219201253_value_model_score_round";
const ticketMigration = "20261231023127_value_model_score_round_tickets";

describe("공고 단위 재생 값 표 스키마", () => {
  test("한 줄은 (build, 업체, 공고, 모델)이고 값·재생 결과·표본 안 여부가 모두 있다", () => {
    const config = getTableConfig(valueModelScoreRound);

    expect(config.schema).toBe("mart");
    expect(config.primaryKeys.map((key) => key.columns.map((column) => column.name))).toEqual([
      ["build_id", "supplier_party_id", "auction_attempt_id", "model_id"],
    ]);
    const nullable = columnNullability(valueModelScoreRound);
    for (const name of ["multiple_ten_thousandths", "replay_awarded", "in_sample", "auction_revision_id", "award_month_kst"]) {
      expect(nullable[name]).toBe(true);
    }
    expect(checkNames(valueModelScoreRound)).toEqual(expect.arrayContaining([
      "value_model_score_round_model_known",
      "value_model_score_round_month_first_day",
      "value_model_score_round_multiple_positive",
    ]));
    expect(foreignKeyColumnSets(valueModelScoreRound)).toEqual([{ columns: ["build_id"], foreignTable: "build" }]);
    expect(forbiddenMartColumns(valueModelScoreRound)).toEqual([]);
  });

  test("옮겨 온 줄도 그 줄을 계산한 build의 계보를 든다", () => {
    const nullable = columnNullability(valueModelScoreRound);

    for (const name of ["computed_in_build_id", "source_release_id", "calc_version", "computed_at"]) {
      expect(nullable[name]).toBe(true);
    }
  });

  test("값 목록은 비울 수 있고, 있으면 K2 줄의 스무 칸이며 첫 칸이 고른 배수다", () => {
    // 이 열을 모르는 앞 버전 재생 작업으로 롤백해도 줄을 쓸 수 있어야 한다.
    expect(columnNullability(valueModelScoreRound).ticket_multiples).toBe(false);
    expect(checkNames(valueModelScoreRound)).toContain("value_model_score_round_tickets_shape");

    const sql = migrationSql(ticketMigration);
    expect(sql).toContain('ADD COLUMN "ticket_multiples" smallint[]');
    expect(sql).toContain("\"model_id\" = 'k2'");
    expect(sql).toContain(`cardinality("ticket_multiples") = ${learnedPickTickets.count}`);
    expect(sql).toContain('"ticket_multiples"[1] = "multiple_ten_thousandths"');
    expect(sql).toContain(`${learnedPickTickets.fromTenThousandths} <= all ("ticket_multiples")`);
    expect(sql).toContain(`${learnedPickTickets.toTenThousandths} >= all ("ticket_multiples")`);
    // 재생 작업이 도는 동안 표를 훑느라 잠금을 오래 쥐지 않는다.
    expect(sql.trimEnd()).toEndWith("NOT VALID;");
  });

  test("마이그레이션이 표와 build FK를 만든다", () => {
    const sql = migrationSql(migration);

    expect(sql).toContain('CREATE TABLE "mart"."value_model_score_round"');
    expect(sql).toContain('REFERENCES "mart"."build"("build_id")');
  });
});
