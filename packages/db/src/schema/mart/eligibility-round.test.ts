import { describe, expect, test } from "bun:test";
import { getTableConfig } from "drizzle-orm/pg-core";

import { eligibilityAreaPeriodSummary, eligibilityRound } from "./eligibility-round";
import { openAuctionSnapshot } from "./open-auction-snapshot";
import { orgRoundSummary } from "./round-summary";
import { ingestRun } from "../ingest/run";
import {
  checkNames,
  columnNullability,
  foreignKeyColumnSets,
  forbiddenMartColumns,
  indexColumnNames,
  migrationSql,
} from "./table-config.fixture";

const migration = "20261213183351_web_redesign_first_wave";

describe("참가제한지역 회차 mart 표 스키마", () => {
  test("한 줄은 (build, 회차, 참가제한지역)이고 build 원장 말고는 FK를 걸지 않는다", () => {
    const config = getTableConfig(eligibilityRound);

    expect(config.schema).toBe("mart");
    expect(config.primaryKeys.map((key) => key.columns.map((column) => column.name))).toEqual([
      ["build_id", "auction_attempt_id", "eligibility_area_code_value_id"],
    ]);
    // core FK는 만들 때 core 표를 잠가 백필 투영과 부딪친다(EAT-340).
    expect(foreignKeyColumnSets(eligibilityRound)).toEqual([{ columns: ["build_id"], foreignTable: "build" }]);
    expect(indexColumnNames(eligibilityRound, "eligibility_round_build_area_opened_idx")).toEqual([
      "build_id",
      "eligibility_area_code_value_id",
      "opened_at",
    ]);
    expect(checkNames(eligibilityRound)).toEqual(expect.arrayContaining([
      "eligibility_round_result_allowed",
      "eligibility_round_currency_required_with_amount",
      "eligibility_round_below_floor_within_bids",
    ]));
    expect(columnNullability(eligibilityRound).result).toBe(true);
    expect(forbiddenMartColumns(eligibilityRound)).toEqual([]);
  });

  test("기간 요약은 (build, 지역, 기간)이고 하한미달은 비율이 아니라 분자·분모로 싣는다", () => {
    const config = getTableConfig(eligibilityAreaPeriodSummary);

    expect(config.primaryKeys.map((key) => key.columns.map((column) => column.name))).toEqual([
      ["build_id", "eligibility_area_code_value_id", "period"],
    ]);
    const nullable = columnNullability(eligibilityAreaPeriodSummary);
    for (const name of ["round_count", "organization_count", "awarded_round_count", "bid_count", "below_floor_bid_count"]) {
      expect(nullable[name]).toBe(true);
    }
    expect(foreignKeyColumnSets(eligibilityAreaPeriodSummary)).toEqual([
      { columns: ["build_id"], foreignTable: "build" },
    ]);
    expect(checkNames(eligibilityAreaPeriodSummary)).toContain("eligibility_area_period_summary_medians_need_awards");
    expect(forbiddenMartColumns(eligibilityAreaPeriodSummary)).toEqual([]);
  });

  test("두 표 모두 building build에만 쓰게 하는 trigger를 붙이고 build 원장이 새 mart 이름을 받는다", () => {
    const sql = migrationSql(migration);

    for (const table of ["eligibility_round", "eligibility_area_period_summary"]) {
      expect(sql).toContain(`CREATE TRIGGER "${table}_build_is_building"`);
      expect(sql).toContain(`ON "mart"."${table}"`);
    }
    expect(sql).toContain("'value_model_score', 'eligibility_round'");
  });
});

describe("화면에 처음 보인 시각 열과 수집 표지 인덱스", () => {
  test("열린 공고와 회차 요약은 보인 시각을 null 허용으로 싣고 build 안에서 최근 순으로 읽는 길이 있다", () => {
    expect(columnNullability(openAuctionSnapshot).first_visible_at).toBe(false);
    expect(columnNullability(orgRoundSummary).result_visible_at).toBe(false);
    expect(indexColumnNames(openAuctionSnapshot, "open_auction_snapshot_build_first_visible_idx")).toEqual([
      "build_id",
      "first_visible_at",
    ]);
    expect(indexColumnNames(orgRoundSummary, "org_round_summary_build_result_visible_idx")).toEqual([
      "build_id",
      "result_visible_at",
    ]);
  });

  test("수집 회차는 갈래·상태·끝난 시각 순으로 찾는다", () => {
    expect(indexColumnNames(ingestRun, "ingest_run_mode_status_ended_idx")).toEqual(["mode", "status", "ended_at"]);
  });

  test("가장 최근에 시작한 회차는 갈래와 시작 시각으로 찾고, 정렬은 `order by started_at desc`와 같은 nulls first다", () => {
    expect(indexColumnNames(ingestRun, "ingest_run_mode_started_idx")).toEqual(["mode", "started_at"]);
    // 열 이름만 보면 `desc()`가 만드는 `nulls last`를 놓친다. 그 색인으로는 읽는 SQL이 정렬을 건너뛰지 못한다(#1302).
    const startedAt = getTableConfig(ingestRun)
      .indexes.find((index) => index.config.name === "ingest_run_mode_started_idx")
      ?.config.columns.at(1);
    expect(startedAt).toMatchObject({ indexConfig: { order: "desc", nulls: "first" } });
  });
});
