import { describe, expect, test } from "bun:test";
import { getTableConfig } from "drizzle-orm/pg-core";

import { migrationSql } from "../mart/table-config.fixture";
import { valueSplitAssignment } from "./value-split-assignments";

const config = getTableConfig(valueSplitAssignment);
const uniqueColumns = (name: string) =>
  config.uniqueConstraints.find((constraint) => constraint.name === name)?.columns.map((column) => column.name);

describe("값 나누기 배정 schema", () => {
  test("번호 하나는 공고와 기초금액마다 한 장이고, 금액과 순번은 묶음 안에서 겹치지 않는다", () => {
    expect(uniqueColumns("value_split_assignment_number_key")).toEqual(["auction_attempt_id", "base_amount", "business_number"]);
    expect(uniqueColumns("value_split_assignment_amount_key")).toEqual(["workspace_id", "auction_attempt_id", "base_amount", "amount"]);
    expect(uniqueColumns("value_split_assignment_sequence_key")).toEqual(["workspace_id", "auction_attempt_id", "base_amount", "assignment_sequence"]);
  });

  test("앞 버전 서버가 적지 않는 열은 비울 수 있고, split-1만 쓰는 기대 낙찰 열도 비울 수 있다", () => {
    const optional = [
      "business_number", "ordering_bid_count",
      "expected_win_ratio", "first_multiple_ten_thousandths", "first_expected_win_ratio", "expected_round_count",
    ];
    for (const name of optional) {
      expect(config.columns.find((column) => column.name === name), name).toMatchObject({ notNull: false, hasDefault: false });
    }
  });

  test("번호를 더하는 마이그레이션은 열과 제약을 더하기만 하고 지우거나 바꾸지 않는다", () => {
    const migration = migrationSql("20261230161108_value_split_business_number");
    expect(migration).not.toMatch(/\bDROP\b|\bRENAME\b|\bSET NOT NULL\b|\bUPDATE\b|\bDELETE\b/iu);
  });
});
